import { ANALYSIS_VERSION, type AnalysisResult, type DesignDocument, type PaletteColor } from '../domain/types';
import { buildHeatGrid } from '../vision/heat';
import { buildInkMask, buildOwnerMap, classifyInk } from '../vision/ink';
import { extractPalette } from '../vision/quantize';
import { downscale, workingScale, type Raster } from '../vision/raster';
import { estimateNoise, segmentByColor } from '../vision/segment';
import { findSurfaces, planeColor } from '../vision/surfaces';
import { findText } from '../vision/text';
import { composeDesign } from './compose';
import { computeMetrics } from './metrics';

export interface Progress {
  stage: string;
  /** Completed share of all stages, 0–1. */
  value: number;
  palette?: PaletteColor[];
}

export interface AnalysisOutput {
  analysis: AnalysisResult;
  design: DesignDocument;
}

export function analyzeRaster(source: Raster, onProgress: (progress: Progress) => void = () => {}): AnalysisOutput {
  const started = performance.now();
  onProgress({ stage: 'Preparing pixels', value: 0.02 });
  const scale = workingScale(source.width, source.height);
  const raster = downscale(source, scale);

  onProgress({ stage: 'Extracting colours', value: 0.08 });
  const palette = extractPalette(raster);
  onProgress({ stage: 'Measuring noise', value: 0.2, palette });
  const noise = estimateNoise(raster);
  const tolerance = noise > 0.3 ? 5 : noise > 0.12 ? 3 : 2;

  onProgress({ stage: 'Tracing regions', value: 0.25 });
  const comps = segmentByColor(raster, tolerance, (f) => onProgress({ stage: 'Tracing regions', value: 0.25 + f * 0.25 }));
  onProgress({ stage: 'Finding boxes', value: 0.55 });
  const scan = findSurfaces(raster, comps, tolerance);

  onProgress({ stage: 'Separating content', value: 0.68 });
  const owners = buildOwnerMap(raster, scan);
  const mask = buildInkMask(raster, comps, scan, owners);
  const ink = classifyInk(raster, mask, owners);

  onProgress({ stage: 'Measuring text', value: 0.8 });
  const { blocks, icons } = findText(raster, scan, ink.marks);

  onProgress({ stage: 'Building layout', value: 0.9 });
  const design = composeDesign({ width: raster.width, height: raster.height, scan, ink, blocks, icons }, scale, source.width, source.height);
  const heat = buildHeatGrid(raster, planeColor(scan.background.plane, 0, 0));
  const metrics = computeMetrics(design, heat);

  const elements = Object.values(design.elements);
  const count = (...kinds: string[]) => elements.filter((el) => kinds.includes(el.kind)).length;
  const warnings: string[] = [];
  if (scale < 1) warnings.push(`Analysed at ${Math.round(scale * 100)}% resolution; positions may be off by about ${Math.ceil(1 / scale)}px.`);
  if (noise > 0.12) warnings.push('Compression noise found. Subtle borders and near-identical colours may be missed; a PNG capture gives better results.');
  if (ink.images.length) warnings.push('Text placed on top of pictures is not separated from the picture.');
  if (ink.dropped > 200) warnings.push(`${ink.dropped} marks were too irregular to classify and were left out.`);
  if (elements.length === 0) warnings.push('No clear regions were found. You can still draw elements by hand or pick regions with the smart selection tool.');

  onProgress({ stage: 'Done', value: 1 });
  return {
    design,
    analysis: {
      version: ANALYSIS_VERSION, analysedAt: Date.now(), durationMs: Math.round(performance.now() - started),
      scale, tolerance, noise, palette,
      gradients: elements.filter((el) => el.style.gradient).map((el) => ({
        gradient: el.style.gradient!, rect: el.rect,
        error: Math.round((scan.surfaces.find((s) => s.gradient === el.style.gradient)?.gradientError ?? 0) * 10) / 10,
      })),
      metrics, heat, warnings,
      counts: {
        surfaces: count('container', 'header', 'card', 'button', 'input'), textBlocks: count('text'), images: count('image', 'icon'), dividers: count('divider'),
      },
    },
  };
}
