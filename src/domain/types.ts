/** All coordinates are in design pixels of the stored (cropped, scaled) screenshot. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Hex = string;

export interface GradientStop {
  color: Hex;
  /** 0–1 along the gradient line. */
  at: number;
}

export interface Gradient {
  /** CSS linear-gradient angle in degrees. */
  angle: number;
  stops: GradientStop[];
}

export interface Shadow {
  y: number;
  blur: number;
  color: Hex;
  alpha: number;
}

export type ElementKind =
  | 'container'
  | 'header'
  | 'navigation'
  | 'card'
  | 'button'
  | 'input'
  | 'image'
  | 'icon'
  | 'text'
  | 'divider';

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ElementStyle {
  fill: Hex | null;
  gradient: Gradient | null;
  borderColor: Hex | null;
  borderWidth: number;
  radius: number;
  shadow: Shadow | null;
  opacity: number;
}

export type TextRole = 'heading' | 'body' | 'label';
export type TextAlign = 'left' | 'center' | 'right';
export type Provenance = 'estimated' | 'edited';

export interface TextStyle {
  /** Empty until someone transcribes it: wording is never read from pixels. */
  content: string;
  role: TextRole;
  color: Hex;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  letterSpacing: number;
  align: TextAlign;
  /** Measured ink extents of every line, relative to the element box. */
  lines: Rect[];
  provenance: { fontSize: Provenance; fontWeight: Provenance; fontFamily: 'unknown' | 'edited' };
}

export interface ResponsiveRules {
  /** Widest breakpoint at which children stack into one column. */
  stackAt: 'auto' | 'tablet' | 'mobile' | 'never';
  hideOnTablet: boolean;
  hideOnMobile: boolean;
}

export interface Evidence {
  origin: 'detected' | 'manual';
  /** Heuristic score from measured evidence, 0–1. Not a probability. */
  confidence: number;
  reasons: string[];
  /** Region of the screenshot the element came from; used for image crops. */
  rect: Rect;
}

export interface DesignElement {
  id: string;
  name: string;
  kind: ElementKind;
  parentId: string | null;
  /** Back-to-front paint order. */
  children: string[];
  rect: Rect;
  visible: boolean;
  locked: boolean;
  style: ElementStyle;
  text: TextStyle | null;
  responsive: ResponsiveRules;
  evidence: Evidence;
}

export interface DesignDocument {
  width: number;
  height: number;
  background: Hex;
  rootIds: string[];
  elements: Record<string, DesignElement>;
}

export interface PaletteColor {
  hex: Hex;
  /** Share of analysed pixels, 0–1. */
  share: number;
  /** True when `hex` is an exact pixel value covering most of the cluster. */
  exact: boolean;
}

export interface GradientSample {
  gradient: Gradient;
  rect: Rect;
  /** Mean per-channel error of the linear fit, 0–255. */
  error: number;
}

export interface AlignmentLine {
  axis: 'x' | 'y';
  position: number;
  edge: 'start' | 'center' | 'end';
  count: number;
}

export interface SpacingStat {
  value: number;
  count: number;
}

export interface TypeSizeStat {
  size: number;
  count: number;
}

export interface LayoutMetrics {
  contentLeft: number;
  contentRight: number;
  columns: { count: number; width: number; gutter: number; evidence: number } | null;
  alignments: AlignmentLine[];
  spacing: SpacingStat[];
  /** Null when too few gaps exist, or no unit beats chance. */
  baseUnit: { unit: number; fit: number; samples: number } | null;
  radii: SpacingStat[];
  typeSizes: TypeSizeStat[];
  /** Share of cells containing visible detail, 0–1. */
  density: number;
  /** Centre of visual mass, 0–1 on each axis. */
  balance: { x: number; y: number };
  dominantAlignment: { align: TextAlign; share: number } | null;
}

export interface HeatGrid {
  cols: number;
  rows: number;
  cell: number;
  /** 0–100 per cell. */
  detail: number[];
  mass: number[];
}

export interface AnalysisResult {
  version: number;
  analysedAt: number;
  durationMs: number;
  /** Working resolution divided by screenshot resolution. */
  scale: number;
  tolerance: number;
  noise: number;
  palette: PaletteColor[];
  gradients: GradientSample[];
  metrics: LayoutMetrics;
  heat: HeatGrid;
  counts: { surfaces: number; textBlocks: number; images: number; dividers: number };
  warnings: string[];
}

export interface ScreenshotMeta {
  /** Key of the stored image blob. */
  imageId: string;
  fileName: string;
  mime: string;
  width: number;
  height: number;
  byteSize: number;
  sha256: string | null;
}

export interface Page {
  id: string;
  name: string;
  screenshot: ScreenshotMeta;
  analysis: AnalysisResult | null;
  design: DesignDocument;
}

export interface ColorToken {
  id: string;
  name: string;
  value: Hex;
}

export interface SizeToken {
  id: string;
  name: string;
  value: number;
}

export interface TypeToken {
  id: string;
  name: string;
  size: number;
  weight: number;
  lineHeight: number;
  family: string;
}

export interface TokenSet {
  colors: ColorToken[];
  spacing: SizeToken[];
  radii: SizeToken[];
  type: TypeToken[];
}

export interface Project {
  id: string;
  schemaVersion: number;
  name: string;
  createdAt: number;
  updatedAt: number;
  isSample: boolean;
  pages: Page[];
  activePageId: string | null;
  tokens: TokenSet;
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: number;
  pageCount: number;
  elementCount: number;
  isSample: boolean;
  thumbnail: Blob | null;
}

export interface Snapshot {
  id: string;
  projectId: string;
  label: string;
  kind: 'manual' | 'automatic';
  createdAt: number;
  project: Project;
}

export const SCHEMA_VERSION = 1;
export const ANALYSIS_VERSION = 1;
