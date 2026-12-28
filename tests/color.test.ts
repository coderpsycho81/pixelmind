import { describe, expect, it } from 'vitest';
import { contrastRatio, describeColor, formatHsl, formatRgb, normalizeHex, wcag } from '../src/vision/color';
import { extractPalette } from '../src/vision/quantize';
import { createRaster, downscale, fillRect, workingScale } from '../src/vision/raster';

describe('colour conversion', () => {
  it('normalises hex input and rejects anything else', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc');
    expect(normalizeHex(' 1f6b4f ')).toBe('#1f6b4f');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('red')).toBeNull();
  });
  it('formats rgb and hsl', () => {
    expect(formatRgb('#1f6b4f')).toBe('rgb(31, 107, 79)');
    expect(formatHsl('#ff0000')).toBe('hsl(0, 100%, 50%)');
    expect(formatHsl('#808080')).toBe('hsl(0, 0%, 50%)');
  });
  it('names colours in plain words', () => {
    expect(describeColor('#ffffff')).toBe('white');
    expect(describeColor('#1f6b4f')).toBe('dark-green');
  });
});

describe('WCAG contrast', () => {
  it('matches reference ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
  it('applies the large-text thresholds', () => {
    expect(wcag('#777777', '#ffffff', 16, 400).aa).toBe(false);
    expect(wcag('#777777', '#ffffff', 24, 400).aa).toBe(true);
    expect(wcag('#777777', '#ffffff', 19, 700).large).toBe(true);
    expect(wcag('#777777', '#ffffff', 19, 600).large).toBe(false);
  });
});

describe('palette', () => {
  it('keeps close but distinct flat colours apart', () => {
    const raster = createRaster(200, 100, [245, 243, 238]);
    fillRect(raster, { x: 0, y: 0, w: 50, h: 100 }, [255, 255, 255]);
    expect(extractPalette(raster).map((c) => [c.hex, c.share])).toEqual([['#f5f3ee', 0.75], ['#ffffff', 0.25]]);
  });
  it('returns exact flat colours with their true shares', () => {
    const raster = createRaster(100, 100, [246, 244, 239]);
    fillRect(raster, { x: 0, y: 0, w: 50, h: 40 }, [31, 107, 79]);
    fillRect(raster, { x: 60, y: 60, w: 10, h: 10 }, [200, 30, 40]);
    const palette = extractPalette(raster);
    expect(palette.map((c) => c.hex)).toEqual(['#f6f4ef', '#1f6b4f', '#c81e28']);
    expect(palette[1]!.share).toBeCloseTo(0.2, 5);
    expect(palette.every((c) => c.exact)).toBe(true);
  });
  it('is deterministic', () => {
    const raster = createRaster(64, 64);
    for (let i = 0; i < raster.data.length; i++) if (i % 4 !== 3) raster.data[i] = (i * 7919) % 256;
    expect(extractPalette(raster)).toEqual(extractPalette(raster));
  });
});

describe('downscale', () => {
  it('averages areas and never enlarges', () => {
    const raster = createRaster(4, 2, [0, 0, 0]);
    fillRect(raster, { x: 0, y: 0, w: 1, h: 2 }, [200, 200, 200]);
    const half = downscale(raster, 0.5);
    expect([half.width, half.height]).toEqual([2, 1]);
    expect(half.data[0]).toBe(100);
    expect(downscale(raster, 2)).toBe(raster);
  });
  it('keeps very tall captures within budget', () => {
    const s = workingScale(1440, 16000);
    expect(1440 * s * 16000 * s).toBeLessThanOrEqual(7_000_001);
  });
});
