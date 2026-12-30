import { describe, it, expect } from 'vitest';
import {
  parseSvgPath,
  parseSvgPathSubpaths,
  fillPolygon,
  fillSubpaths,
  renderSvgPath,
  strokeSubpaths,
  type Point,
} from '../src/svg-path.js';
import { Canvas } from '../src/canvas.js';

/** Every lit pixel as `x,y`, row-major — exact painted geometry, not just a count. */
function litPixels(canvas: Canvas): string[] {
  const out: string[] = [];
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (canvas.getPixel(x, y)[0] === 255) out.push(`${x},${y}`);
    }
  }
  return out;
}

describe('parseSvgPath', () => {
  it('parses absolute MoveTo', () => {
    const points = parseSvgPath('M10 20');
    expect(points).toEqual([{ x: 10, y: 20 }]);
  });

  it('parses relative moveTo', () => {
    const points = parseSvgPath('M10 20 m5 5');
    expect(points).toEqual([
      { x: 10, y: 20 },
      { x: 15, y: 25 },
    ]);
  });

  it('parses absolute LineTo', () => {
    const points = parseSvgPath('M0 0 L10 10 L20 0');
    expect(points).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 0 },
    ]);
  });

  it('parses relative lineTo', () => {
    const points = parseSvgPath('M10 10 l5 0 l0 5');
    expect(points).toEqual([
      { x: 10, y: 10 },
      { x: 15, y: 10 },
      { x: 15, y: 15 },
    ]);
  });

  it('parses absolute H and V', () => {
    const points = parseSvgPath('M0 0 H10 V10');
    expect(points).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ]);
  });

  it('parses relative h and v', () => {
    const points = parseSvgPath('M10 10 h5 v5');
    expect(points).toEqual([
      { x: 10, y: 10 },
      { x: 15, y: 10 },
      { x: 15, y: 15 },
    ]);
  });

  it('parses Z (closePath)', () => {
    const points = parseSvgPath('M0 0 L10 0 L10 10 Z');
    expect(points).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 0 },
    ]);
  });

  it('parses z (relative closePath)', () => {
    const points = parseSvgPath('M5 5 L15 5 L15 15 z');
    expect(points).toEqual([
      { x: 5, y: 5 },
      { x: 15, y: 5 },
      { x: 15, y: 15 },
      { x: 5, y: 5 },
    ]);
  });

  it('parses implicit lineTo after M', () => {
    const points = parseSvgPath('M0 0 10 10 20 0');
    expect(points).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 0 },
    ]);
  });

  it('parses multiple L coordinates', () => {
    const points = parseSvgPath('M0 0 L10 0 20 10 30 0');
    expect(points).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 10 },
      { x: 30, y: 0 },
    ]);
  });

  it('samples absolute cubic bezier C along the curve', () => {
    const points = parseSvgPath('M0 0 C1 2 3 4 5 6');
    expect(points).toHaveLength(13); // start + 12 samples
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points.at(-1)).toEqual({ x: 5, y: 6 });
  });

  it('samples relative cubic bezier c to the correct endpoint', () => {
    const points = parseSvgPath('M10 10 c1 2 3 4 5 6');
    expect(points[0]).toEqual({ x: 10, y: 10 });
    expect(points.at(-1)).toEqual({ x: 15, y: 16 });
  });

  it('samples quadratic bezier Q through the curve midpoint', () => {
    const points = parseSvgPath('M0 0 Q8 16 16 0');
    expect(points.at(-1)).toEqual({ x: 16, y: 0 });
    // The t=0.5 sample sits at the curve apex (8, 8) — an endpoint-jump would skip it
    const mid = points[Math.floor(points.length / 2)]!;
    expect(mid.x).toBeCloseTo(8, 5);
    expect(mid.y).toBeCloseTo(8, 5);
  });

  it('samples relative quadratic bezier q to the correct endpoint', () => {
    const points = parseSvgPath('M10 10 q5 10 10 0');
    expect(points[0]).toEqual({ x: 10, y: 10 });
    expect(points.at(-1)).toEqual({ x: 20, y: 10 });
  });

  // Sample s of 12 is at (step · s, s²) on the quadratic and (step · s, s³) on the cubic
  it.each([
    ['quadratic', 'M0 0Q72 0 144 144', 12, 2],
    ['cubic', 'M0 0C576 0 1152 0 1728 1728', 144, 3],
  ])('samples a %s through whole points exactly', (_curve, d, step, power) => {
    const whole = Array.from({ length: 13 }, (_, s) => ({ x: step * s, y: s ** power }));
    expect(parseSvgPath(d)).toEqual(whole);
  });

  it('samples an absolute arc A and preserves its endpoint', () => {
    const points = parseSvgPath('M0 0 A10 10 0 0 1 20 20');
    expect(points.length).toBeGreaterThan(2);
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points.at(-1)).toEqual({ x: 20, y: 20 });
    expect(points.slice(1, -1).some((point) => point.x !== point.y)).toBe(true);
  });

  it('samples a relative arc a to the correct endpoint', () => {
    const points = parseSvgPath('M10 10 a5 5 0 0 1 10 10');
    expect(points.length).toBeGreaterThan(2);
    expect(points[0]).toEqual({ x: 10, y: 10 });
    expect(points.at(-1)).toEqual({ x: 20, y: 20 });
  });

  it.each(['M2 12A10 10 0 0 1 22 12', 'M22 12A10 10 0 0 0 2 12'])(
    'samples the top of a circle exactly: %s',
    (d) => {
      expect(parseSvgPath(d)).toContainEqual({ x: 12, y: 2 });
    },
  );

  it.each([
    ['quadratic', 'M1.7 0.7Q18.3 30.1 5.9 31.9', 'M5.9 31.9Q18.3 30.1 1.7 0.7'],
    ['cubic', 'M1.3 0.7C23.1 30.7 16.9 13.3 5.7 31.9', 'M5.7 31.9C16.9 13.3 23.1 30.7 1.3 0.7'],
    ['arc on a vertical chord', 'M5 0A16 16 0 0 1 5 32', 'M5 32A16 16 0 0 0 5 0'],
  ])('samples the same points from either end: %s', (_curve, down, up) => {
    const points = parseSvgPath(down);
    expect(points.length).toBeGreaterThan(2);
    expect(parseSvgPath(up).reverse()).toEqual(points);
  });

  it('parses repeated arc segments', () => {
    const points = parseSvgPath('M0 0 A5 5 0 0 1 10 0 5 5 0 0 1 20 0');
    expect(points.at(-1)).toEqual({ x: 20, y: 0 });
    expect(points.some((point) => point.x < 10 && point.y < 0)).toBe(true);
    expect(points.some((point) => point.x > 10 && point.y < 0)).toBe(true);
  });

  it('parses compact one-character arc flags', () => {
    const points = parseSvgPath('M0 0 A10 10 0 0110 20');
    expect(points.length).toBeGreaterThan(2);
    expect(points.at(-1)).toEqual({ x: 10, y: 20 });
  });

  it('parses compact arc flags before signed endpoint coordinates', () => {
    expect(parseSvgPath('M0 0 A10 10 0 01-10-20').at(-1)).toEqual({ x: -10, y: -20 });
  });

  it('honors the large-arc flag', () => {
    const small = parseSvgPath('M0 0 A10 10 0 0 1 10 0');
    const large = parseSvgPath('M0 0 A10 10 0 1 1 10 0');
    expect(large.length).toBeGreaterThan(small.length);
    expect(Math.min(...large.map((point) => point.y))).toBeLessThan(
      Math.min(...small.map((point) => point.y)),
    );
  });

  it('honors the sweep flag', () => {
    const increasing = parseSvgPath('M0 0 A10 10 0 0 1 20 0');
    const decreasing = parseSvgPath('M0 0 A10 10 0 0 0 20 0');
    expect(Math.min(...increasing.map((point) => point.y))).toBeCloseTo(-10, 5);
    expect(Math.max(...decreasing.map((point) => point.y))).toBeCloseTo(10, 5);
  });

  it('honors x-axis rotation', () => {
    const unrotated = parseSvgPath('M0 0 A12 6 0 0 1 16 8');
    const rotated = parseSvgPath('M0 0 A12 6 45 0 1 16 8');
    const unrotatedMid = unrotated[Math.floor(unrotated.length / 2)]!;
    const rotatedMid = rotated[Math.floor(rotated.length / 2)]!;
    expect(rotatedMid.x).not.toBeCloseTo(unrotatedMid.x, 2);
    expect(rotatedMid.y).not.toBeCloseTo(unrotatedMid.y, 2);
    expect(rotated.at(-1)).toEqual({ x: 16, y: 8 });
  });

  it('scales radii that are too small to connect the endpoints', () => {
    const points = parseSvgPath('M0 0 A1 1 0 0 1 10 0');
    expect(Math.min(...points.map((point) => point.y))).toBeLessThanOrEqual(-4.75);
    expect(points.at(-1)).toEqual({ x: 10, y: 0 });
  });

  it('scales subnormal radii without collapsing the arc to a chord', () => {
    const points = parseSvgPath('M0 0 A1e-320 1e-320 0 0 1 10 0');
    expect(points.length).toBeGreaterThan(2);
    expect(points.length).toBeLessThanOrEqual(4097);
    expect(points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(
      true,
    );
    expect(points.at(-1)).toEqual({ x: 10, y: 0 });
  });

  it('treats negative radii as positive', () => {
    const positive = parseSvgPath('M0 0 A10 5 20 0 1 15 10');
    const negative = parseSvgPath('M0 0 A-10 -5 20 0 1 15 10');
    expect(negative).toEqual(positive);
  });

  it('renders a zero-radius arc as a line', () => {
    expect(parseSvgPath('M2 3 A0 5 30 1 1 8 9')).toEqual([
      { x: 2, y: 3 },
      { x: 8, y: 9 },
    ]);
  });

  it('omits an arc whose endpoint equals the current point', () => {
    expect(parseSvgPath('M2 3 A5 5 0 1 1 2 3')).toEqual([{ x: 2, y: 3 }]);
  });

  it('keeps the current point after omitting an identical-endpoint relative arc', () => {
    expect(parseSvgPath('M2 3 a5 5 0 1 1 0 0 l1 2').at(-1)).toEqual({ x: 3, y: 5 });
  });

  it('produces deterministic source-space arc samples', () => {
    expect(parseSvgPath('M0 0 A12 7 30 1 0 20 4')).toHaveLength(11);
  });

  it('preserves the endpoint for an extremely large finite radius', () => {
    const points = parseSvgPath('M0 0 A1e100 1e100 0 0 1 1 0');
    expect(points).toHaveLength(2);
    expect(points.at(-1)).toEqual({ x: 1, y: 0 });
    expect(points.length).toBeLessThanOrEqual(4097);
  });

  it('does not oversample a huge-radius small arc', () => {
    const points = parseSvgPath('M0 0 A1e16 1e16 0 0 1 1 0');
    expect(points).toHaveLength(2);
    expect(points.at(-1)).toEqual({ x: 1, y: 0 });
  });

  it('samples an extremely large finite-radius large arc without overflow', () => {
    const points = parseSvgPath('M0 0 A1e100 1e100 0 1 1 1 0');
    expect(points.length).toBeGreaterThan(2);
    expect(points.length).toBeLessThanOrEqual(4097);
    expect(points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(
      true,
    );
    expect(points.at(-1)).toEqual({ x: 1, y: 0 });
  });

  it.each([String(Number.MAX_VALUE), '1e999'])(
    'keeps extreme radius sampling bounded for %s',
    (radius) => {
      const points = parseSvgPath(`M0 0 A${radius} ${radius} 0 0 1 1 0`);
      expect(points.at(-1)).toEqual({ x: 1, y: 0 });
      expect(points.length).toBeLessThanOrEqual(4097);
    },
  );

  it('resets cubic smooth-control reflection after an arc', () => {
    const chained = parseSvgPath('M0 0 C0 8 8 8 8 0 A4 4 0 0 1 16 0 S20 4 24 0');
    const standalone = parseSvgPath('M16 0 S20 4 24 0');
    expect(chained.slice(-standalone.length)).toEqual(standalone);
  });

  it('falls back to the current point for S with no preceding curve', () => {
    const points = parseSvgPath('M0 0 S3 4 5 6');
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points.at(-1)).toEqual({ x: 5, y: 6 });
  });

  it('reflects the control point for smooth cubic S', () => {
    // C ends with control (8,8); S reflects it to (8,-8) around the join (8,0)
    const points = parseSvgPath('M0 0 C0 8 8 8 8 0 S16 -8 16 0');
    expect(points).toHaveLength(25); // start + 12 + 12
    expect(points.at(-1)).toEqual({ x: 16, y: 0 });
    // The S segment dips below the axis because the reflected control pulls it down
    expect(points[13]!.y).toBeLessThan(0);
  });

  it('falls back to the current point for T with no preceding curve', () => {
    const points = parseSvgPath('M0 0 T10 20');
    expect(points.at(-1)).toEqual({ x: 10, y: 20 });
  });

  it('reflects the control point for smooth quadratic T', () => {
    // Q control (4,8) reflects around (8,0) to (12,-8): second hump mirrors below the axis
    const points = parseSvgPath('M0 0 Q4 8 8 0 T16 0');
    expect(points.at(-1)).toEqual({ x: 16, y: 0 });
    const tMid = points[1 + 12 + 5]!; // t=0.5 of the T segment
    expect(tMid.y).toBeLessThan(0);
  });

  it('handles negative coordinates', () => {
    const points = parseSvgPath('M-5-10 L-20-30');
    expect(points).toEqual([
      { x: -5, y: -10 },
      { x: -20, y: -30 },
    ]);
  });

  it('handles comma-separated coordinates', () => {
    const points = parseSvgPath('M0,0 L10,10');
    expect(points).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ]);
  });

  it('returns empty array for empty string', () => {
    expect(parseSvgPath('')).toEqual([]);
  });
});

describe('fillPolygon', () => {
  it('does nothing for fewer than 3 points', () => {
    const c = new Canvas();
    fillPolygon(
      c,
      [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ],
      [255, 0, 0],
    );
    // Should be all black
    expect(c.getPixel(5, 5)).toEqual([0, 0, 0]);
  });

  it('fills a triangle', () => {
    const c = new Canvas();
    const triangle: Point[] = [
      { x: 10, y: 10 },
      { x: 30, y: 10 },
      { x: 20, y: 30 },
      { x: 10, y: 10 }, // close
    ];
    fillPolygon(c, triangle, [255, 0, 0]);
    // Center should be filled
    expect(c.getPixel(20, 15)).toEqual([255, 0, 0]);
    // Outside should be empty
    expect(c.getPixel(0, 0)).toEqual([0, 0, 0]);
  });

  it('fills a rectangle-shaped polygon', () => {
    const c = new Canvas();
    const rect: Point[] = [
      { x: 10, y: 10 },
      { x: 30, y: 10 },
      { x: 30, y: 30 },
      { x: 10, y: 30 },
      { x: 10, y: 10 },
    ];
    fillPolygon(c, rect, [0, 255, 0]);
    expect(c.getPixel(20, 20)).toEqual([0, 255, 0]);
    expect(c.getPixel(5, 5)).toEqual([0, 0, 0]);
  });

  it('clips to canvas bounds', () => {
    const c = new Canvas();
    const bigPoly: Point[] = [
      { x: -10, y: -10 },
      { x: 100, y: -10 },
      { x: 100, y: 100 },
      { x: -10, y: 100 },
      { x: -10, y: -10 },
    ];
    fillPolygon(c, bigPoly, [128, 128, 128]);
    expect(c.getPixel(0, 0)).toEqual([128, 128, 128]);
    expect(c.getPixel(63, 63)).toEqual([128, 128, 128]);
  });
});

describe('renderSvgPath', () => {
  it('fills every pixel of a right triangle and no others', () => {
    const c = new Canvas(16);
    renderSvgPath(c, 'M2 2 L10 2 L10 10 Z', [255, 0, 0], [16, 16], [0, 0, 16, 16]);
    // Pixel centers inside: the hypotenuse counts as a left edge, x = 10 as a right one
    expect(litPixels(c)).toEqual([
      '2,2',
      '3,2',
      '4,2',
      '5,2',
      '6,2',
      '7,2',
      '8,2',
      '9,2',
      '3,3',
      '4,3',
      '5,3',
      '6,3',
      '7,3',
      '8,3',
      '9,3',
      '4,4',
      '5,4',
      '6,4',
      '7,4',
      '8,4',
      '9,4',
      '5,5',
      '6,5',
      '7,5',
      '8,5',
      '9,5',
      '6,6',
      '7,6',
      '8,6',
      '9,6',
      '7,7',
      '8,7',
      '9,7',
      '8,8',
      '9,8',
      '9,9',
    ]);
  });

  it('fills an axis-aligned square path exactly as fillRect does (issue repro)', () => {
    const path = new Canvas(16);
    renderSvgPath(path, 'M2 3 H6 V7 H2 Z', [255, 0, 0], [16, 16], [0, 0, 16, 16]);
    expect(Buffer.compare(path.buffer, new Canvas(16).fillRect(2, 3, 4, 4, 'red').buffer)).toBe(0);
  });

  it('stays inside its target rect when the path fills the whole viewBox', () => {
    const c = new Canvas();
    renderSvgPath(c, 'M0 0 H24 V24 H0 Z', [255, 0, 0], [24, 24], [8, 8, 24, 24]);
    expect(Buffer.compare(c.buffer, new Canvas().fillRect(8, 8, 24, 24, 'red').buffer)).toBe(0);
  });

  it('gives a pixel on an edge two abutting paths share to one of them', () => {
    const c = new Canvas(16);
    renderSvgPath(c, 'M0 0 H4 V4 H0 Z', [255, 0, 0], [16, 16], [0, 0, 16, 16]);
    renderSvgPath(c, 'M4 0 H8 V4 H4 Z', [0, 0, 255], [16, 16], [0, 0, 16, 16]);
    expect(c.getPixel(3, 1)).toEqual([255, 0, 0]);
    expect(c.getPixel(4, 1)).toEqual([0, 0, 255]);
    expect(litPixels(c)).toHaveLength(16);
  });

  // The diagonal runs through the center of every pixel (i, i), which is on the lower
  // triangle's right edge and the upper triangle's left edge, so the upper one takes it.
  it.each([
    ['the same way', (n: number) => `M0 0L${n} ${n}V0Z`],
    ['opposite ways', (n: number) => `M${n} ${n}L0 0H${n}Z`],
  ])('splits every square between two triangles that draw the diagonal %s', (_way, upper) => {
    for (let n = 1; n <= 64; n++) {
      const lower = new Canvas();
      const over = new Canvas();
      fillSubpaths(lower, parseSvgPathSubpaths(`M0 0L${n} ${n}H0Z`), 'red');
      fillSubpaths(over, parseSvgPathSubpaths(upper(n)), 'red');

      expect([n, litPixels(lower).length]).toEqual([n, (n * (n - 1)) / 2]);
      expect([n, litPixels(over).length]).toEqual([n, (n * (n + 1)) / 2]);
      expect([n, litPixels(over.blit(lower)).length]).toEqual([n, n * n]);
    }
  });

  // One curve splits the 32×32 square: the left path runs down it, the right one back up
  it.each([
    ['quadratic', 5, 'Q18 31 5 32', 5, 'Q18 31 5 0'],
    ['quadratic past the edge', 30, 'Q1 8 28 32', 28, 'Q1 8 30 0'],
    ['cubic', 12, 'C23 30 16 13 6 32', 6, 'C16 13 23 30 12 0'],
    ['cubic crossing back', 24, 'C27 24 17 2 20 32', 20, 'C17 2 27 24 24 0'],
    ['arc', 28, 'A10 10 0 1 0 19 32', 19, 'A10 10 0 1 1 28 0'],
    ['arc turned 30°', 17, 'A12 12 30 1 0 26 32', 26, 'A12 12 30 1 1 17 0'],
    ['arc turned 45°', 30, 'A16 16 45 0 0 5 32', 5, 'A16 16 45 0 1 30 0'],
    ['arc turned 90°', 3, 'A13 13 90 0 1 20 32', 20, 'A13 13 90 0 0 3 0'],
  ])(
    'splits every pixel between two paths sharing a curve: %s',
    (_curve, top, down, bottom, up) => {
      const left = new Canvas(32);
      const right = new Canvas(32);
      renderSvgPath(left, `M0 0H${top}${down}H0Z`, 'red', [32, 32]);
      renderSvgPath(right, `M32 32H${bottom}${up}H32Z`, 'red', [32, 32]);

      const inLeft = new Set(litPixels(left));
      expect(litPixels(right).filter((pixel) => inLeft.has(pixel))).toEqual([]);
      expect(litPixels(right.blit(left))).toHaveLength(32 * 32);
    },
  );

  // On row 0, halfway down: x from -1.5e200 to 1.5e200, from 1.5e200 to 3e200, and from 0.375 to 1.125
  it.each([
    ['around the canvas', 'M-5e200 -1e200H1e200L2e200 1e200Z', 64 * 64],
    ['beside the canvas', 'M1e200 -1e200H4e200L2e200 1e200Z', 0],
    ['taller than the largest double', `M0.75 -${Number.MAX_VALUE}L0 ${Number.MAX_VALUE}H1.5Z`, 64],
  ])('fills a triangle %s exactly', (_where, path, pixels) => {
    const c = new Canvas();
    fillSubpaths(c, parseSvgPathSubpaths(path), 'red');
    expect(litPixels(c)).toHaveLength(pixels);
  });

  it('renders a simple triangle path', () => {
    const c = new Canvas();
    renderSvgPath(c, 'M0 0 L16 0 L8 16 Z', [255, 0, 0], [16, 16], [0, 0, 64, 64]);
    // Some interior pixel should be filled
    expect(c.getPixel(32, 16)).toEqual([255, 0, 0]);
  });

  it('scales from SVG viewbox to target rect', () => {
    const c = new Canvas();
    // A rectangle covering the full 16x16 viewbox, rendered into a 32x32 region at offset (16,16)
    renderSvgPath(c, 'M0 0 L16 0 L16 16 L0 16 Z', [0, 128, 0], [16, 16], [16, 16, 32, 32]);
    expect(c.getPixel(32, 32)).toEqual([0, 128, 0]);
    expect(c.getPixel(0, 0)).toEqual([0, 0, 0]);
  });

  it('does nothing for zero-size viewbox', () => {
    const c = new Canvas();
    renderSvgPath(c, 'M0 0 L10 10 L0 10 Z', [255, 0, 0], [0, 0]);
    // Should remain black
    let anySet = false;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        if (c.getPixel(x, y)[0] !== 0) anySet = true;
      }
    }
    expect(anySet).toBe(false);
  });

  it.each([16, 32, 64] as const)('renders an arc circle at %d pixels', (size) => {
    const c = new Canvas(size);
    renderSvgPath(c, 'M1 0 A1 1 0 0 1 1 2 A1 1 0 0 1 1 0 Z', [255, 0, 0], [2, 2]);

    expect(c.getPixel(size / 2, size / 2)).toEqual([255, 0, 0]);
    expect(c.getPixel(Math.round(size * 0.78), Math.round(size * 0.13))).toEqual([255, 0, 0]);
    expect(c.getPixel(0, 0)).toEqual([0, 0, 0]);
  });

  it('increases arc sampling for the target render scale', () => {
    const path = 'M1 0 A1 1 0 0 1 1 2 A1 1 0 0 1 1 0 Z';
    expect(parseSvgPathSubpaths(path)[0]).toHaveLength(8);

    const c = new Canvas();
    renderSvgPath(c, path, [255, 0, 0], [2, 2]);
    expect(c.getPixel(28, 0)).toEqual([255, 0, 0]);
  });

  it('renders an arc-based even-odd hole', () => {
    const c = new Canvas();
    renderSvgPath(
      c,
      [
        'M32 4 A28 28 0 0 1 32 60 A28 28 0 0 1 32 4 Z',
        'M32 20 A12 12 0 0 1 32 44 A12 12 0 0 1 32 20 Z',
      ].join(' '),
      [0, 255, 0],
      [64, 64],
    );

    expect(c.getPixel(32, 32)).toEqual([0, 0, 0]);
    expect(c.getPixel(12, 32)).toEqual([0, 255, 0]);
    expect(c.getPixel(0, 0)).toEqual([0, 0, 0]);
  });
});

describe('subpaths and implicit closure', () => {
  const countRed = (c: Canvas): number => {
    let n = 0;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        if (c.getPixel(x, y)[0] === 255) n++;
      }
    }
    return n;
  };

  it('fills an unclosed path identically to its Z-closed form', () => {
    const open = new Canvas();
    renderSvgPath(open, 'M 8 8 L 56 8 L 32 56', [255, 0, 0], [64, 64]);
    const closed = new Canvas();
    renderSvgPath(closed, 'M 8 8 L 56 8 L 32 56 Z', [255, 0, 0], [64, 64]);
    const openCount = countRed(open);
    expect(openCount).toBeGreaterThan(500);
    expect(openCount).toBe(countRed(closed));
  });

  it('fills multi-subpath paths with even-odd holes (donut)', () => {
    const c = new Canvas();
    renderSvgPath(c, 'M 8 8 H 56 V 56 H 8 Z M 24 24 H 40 V 40 H 24 Z', [0, 255, 0], [64, 64]);
    expect(c.getPixel(32, 32)).toEqual([0, 0, 0]); // hole stays empty
    expect(c.getPixel(16, 32)).toEqual([0, 255, 0]); // ring is filled
    expect(c.getPixel(32, 12)).toEqual([0, 255, 0]); // top band — no phantom connector notch
  });

  it('parseSvgPathSubpaths returns one ring per subpath', () => {
    const rings = parseSvgPathSubpaths('M 8 8 H 56 V 56 H 8 Z M 24 24 H 40 V 40 H 24 Z');
    expect(rings).toHaveLength(2);
  });

  it('fillSubpaths fills rings with holes directly', () => {
    const c = new Canvas();
    fillSubpaths(
      c,
      [
        [
          { x: 10, y: 10 },
          { x: 50, y: 10 },
          { x: 50, y: 50 },
          { x: 10, y: 50 },
        ],
        [
          { x: 25, y: 25 },
          { x: 35, y: 25 },
          { x: 35, y: 35 },
          { x: 25, y: 35 },
        ],
      ],
      [255, 0, 0],
    );
    expect(c.getPixel(30, 30)).toEqual([0, 0, 0]);
    expect(c.getPixel(15, 30)).toEqual([255, 0, 0]);
  });

  it('parses compact decimal coordinates', () => {
    expect(parseSvgPath('M0 0l.5.5 1 1')).toEqual([
      { x: 0, y: 0 },
      { x: 0.5, y: 0.5 },
      { x: 1.5, y: 1.5 },
    ]);
  });
});

describe('strokeSubpaths', () => {
  it('draws every segment of an open ring and no closing segment', () => {
    const c = new Canvas(16);
    strokeSubpaths(
      c,
      [
        [
          { x: 2, y: 2 },
          { x: 5, y: 2 },
          { x: 5, y: 5 },
        ],
      ],
      [255, 0, 0],
    );
    expect(litPixels(c)).toEqual(['2,2', '3,2', '4,2', '5,2', '5,3', '5,4', '5,5']);
  });

  it('draws the closing segment of a Z-terminated ring', () => {
    const c = new Canvas(16);
    strokeSubpaths(c, parseSvgPathSubpaths('M2,2 L5,2 L5,5 Z'), [255, 0, 0]);
    expect(litPixels(c)).toEqual(['2,2', '3,2', '4,2', '5,2', '3,3', '5,3', '4,4', '5,4', '5,5']);
  });

  it('draws a two-point ring that fill renders as nothing', () => {
    const ring: Point[] = [
      { x: 2, y: 2 },
      { x: 5, y: 5 },
    ];

    const stroked = new Canvas(16);
    strokeSubpaths(stroked, [ring], [255, 0, 0]);
    expect(litPixels(stroked)).toEqual(['2,2', '3,3', '4,4', '5,5']);

    const filled = new Canvas(16);
    fillSubpaths(filled, [ring], [255, 0, 0]);
    expect(litPixels(filled)).toEqual([]);
  });

  it('draws nothing for a one-point ring', () => {
    const c = new Canvas(16);
    strokeSubpaths(c, [[{ x: 4, y: 4 }]], [255, 0, 0]);
    expect(litPixels(c)).toEqual([]);
  });

  it('draws nothing for an empty subpath list', () => {
    const c = new Canvas(16);
    strokeSubpaths(c, [], [255, 0, 0]);
    expect(litPixels(c)).toEqual([]);
  });

  it('clips a segment that runs past both canvas edges', () => {
    const c = new Canvas(16);
    strokeSubpaths(
      c,
      [
        [
          { x: -4, y: 4 },
          { x: 20, y: 4 },
        ],
      ],
      [255, 0, 0],
    );
    expect(litPixels(c)).toEqual(Array.from({ length: 16 }, (_, x) => `${x},4`));
  });

  it('throws RangeError for non-finite geometry', () => {
    const c = new Canvas(16);
    expect(() =>
      strokeSubpaths(
        c,
        [
          [
            { x: 2, y: 2 },
            { x: Number.POSITIVE_INFINITY, y: 5 },
          ],
        ],
        [255, 0, 0],
      ),
    ).toThrow(RangeError);
  });
});

describe('non-finite points', () => {
  const NON_FINITE: [string, number][] = [
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['-Infinity', Number.NEGATIVE_INFINITY],
  ];

  type Draw = (canvas: Canvas, subpaths: Point[][], color: string) => void;
  const DRAWS: [string, Draw][] = [
    ['strokeSubpaths', strokeSubpaths],
    ['fillSubpaths', fillSubpaths],
  ];

  /** Two drawable rings, `bad` replacing one coordinate of the third point of the second. */
  const rings = (axis: 'x' | 'y', bad: number): Point[][] => [
    [
      { x: 1, y: 1 },
      { x: 12, y: 1 },
      { x: 12, y: 6 },
    ],
    [
      { x: 2, y: 8 },
      { x: 13, y: 8 },
      axis === 'x' ? { x: bad, y: 14 } : { x: 13, y: bad },
      { x: 2, y: 14 },
    ],
  ];

  /** A 16×16 canvas carrying one translucent pixel, so any write shows. */
  const seeded = (): Canvas => new Canvas(16).setPixel(0, 15, [1, 2, 3], 17);

  it.each(
    DRAWS.flatMap(([method, draw]) =>
      NON_FINITE.flatMap(([name, value]) =>
        (['x', 'y'] as const).map((axis) => [method, name, axis, draw, value] as const),
      ),
    ),
  )(
    '%s rejects %s as a later point %s of a later subpath before drawing',
    (method, _name, axis, draw, value) => {
      const c = seeded();
      const before = new Uint8Array(c.buffer);
      expect(() => draw(c, rings(axis, value), 'red')).toThrow(
        new RangeError(`${method} point coordinates must be finite`),
      );
      expect(c.buffer).toEqual(before);
    },
  );

  it.each(DRAWS)(
    '%s names itself for the issue repro, before any pixel changes',
    (method, draw) => {
      const ring = [
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: Number.NaN, y: 5 },
        ],
      ];
      const c = new Canvas(16);
      expect(() => draw(c, ring, 'red')).toThrow(
        new RangeError(`${method} point coordinates must be finite`),
      );
      expect(litPixels(c)).toEqual([]);
    },
  );

  it.each(DRAWS)('%s validates the points before resolving the color', (method, draw) => {
    expect(() => draw(seeded(), rings('x', Number.NaN), 'not-a-color')).toThrow(
      new RangeError(`${method} point coordinates must be finite`),
    );
  });

  it.each(DRAWS)('%s rejects a non-finite point in a ring too short to draw', (method, draw) => {
    const c = seeded();
    const before = new Uint8Array(c.buffer);
    const short = [...rings('x', 5).slice(0, 1), [{ x: Number.NaN, y: 3 }]];
    expect(() => draw(c, short, 'red')).toThrow(
      new RangeError(`${method} point coordinates must be finite`),
    );
    expect(c.buffer).toEqual(before);
  });

  it.each(DRAWS)('%s still draws the same rings with every point finite', (_method, draw) => {
    const c = new Canvas(16);
    draw(c, rings('y', 14), 'red');
    expect(litPixels(c).length).toBeGreaterThan(0);
  });

  it('fillPolygon names itself for a non-finite point, before any pixel changes', () => {
    const c = seeded();
    const before = new Uint8Array(c.buffer);
    const triangle = [
      { x: 1, y: 1 },
      { x: 12, y: 1 },
      { x: 6, y: Number.POSITIVE_INFINITY },
    ];
    expect(() => fillPolygon(c, triangle, 'not-a-color')).toThrow(
      new RangeError('fillPolygon point coordinates must be finite'),
    );
    expect(() => fillPolygon(c, triangle, 'red')).toThrow(
      new RangeError('fillPolygon point coordinates must be finite'),
    );
    expect(c.buffer).toEqual(before);
  });
});

describe('renderSvgPath non-finite input', () => {
  const NON_FINITE: [string, number][] = [
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['-Infinity', Number.NEGATIVE_INFINITY],
  ];
  const MODES: [string, { mode: 'fill' | 'stroke' } | undefined][] = [
    ['fill', undefined],
    ['stroke', { mode: 'stroke' }],
  ];
  const SQUARE = 'M1 1 L12 1 L12 12 L1 12 Z';
  const PATH_ERROR = new RangeError('renderSvgPath path coordinates must be finite');
  const VIEW_BOX_ERROR = new RangeError('renderSvgPath svgViewBox dimensions must be finite');
  const TARGET_ERROR = new RangeError(
    'renderSvgPath targetRect coordinates and dimensions must be finite',
  );

  /** A 16×16 canvas carrying one translucent pixel, so any write shows. */
  const seeded = (): Canvas => new Canvas(16).setPixel(0, 15, [1, 2, 3], 17);

  /** Each path parses to at least one non-finite coordinate, by a different command. */
  const PATHS: [string, string][] = [
    ['an L x of 1e999', 'M0 0 L1e999 5 L0 10'],
    ['an L y of -1e999', 'M0 0 L5 -1e999 L0 10'],
    ['an M of 1e999', 'M1e999 0 L5 5 L0 10'],
    ['an H of 1e999', 'M0 0 H1e999 V10 Z'],
    ['a V of -1e999', 'M0 0 V-1e999 H10 Z'],
    ['a C control point of 1e999', 'M0 0 C1e999 0 10 10 0 10 Z'],
    ['a Q end point of 1e999', 'M0 0 Q5 5 0 1e999 Z'],
    ['an A end point of 1e999', 'M0 0 A5 5 0 0 1 1e999 5 Z'],
    ['relative offsets summing past the largest double', 'm1e308 0 l1e308 0 l0 5 z'],
    ['a later subpath after a drawable one', `${SQUARE} M2 8 L13 8 L1e999 14 Z`],
  ];

  it.each(
    PATHS.flatMap(([name, d]) => MODES.map(([mode, opts]) => [name, mode, d, opts] as const)),
  )('rejects %s in %s mode before drawing', (_name, _mode, d, opts) => {
    const c = seeded();
    const before = new Uint8Array(c.buffer);
    expect(() => renderSvgPath(c, d, 'red', [16, 16], undefined, opts)).toThrow(PATH_ERROR);
    expect(c.buffer).toEqual(before);
  });

  it.each(
    [0, 1].flatMap((index) =>
      NON_FINITE.flatMap(([name, value]) =>
        MODES.map(([mode, opts]) => [index, name, mode, value, opts] as const),
      ),
    ),
  )('rejects svgViewBox entry %i = %s in %s mode before drawing', (index, _n, _m, value, opts) => {
    const viewBox: [number, number] = [16, 16];
    viewBox[index] = value;
    const c = seeded();
    const before = new Uint8Array(c.buffer);
    expect(() => renderSvgPath(c, SQUARE, 'red', viewBox, undefined, opts)).toThrow(VIEW_BOX_ERROR);
    expect(c.buffer).toEqual(before);
  });

  it.each(
    [0, 1, 2, 3].flatMap((index) =>
      NON_FINITE.flatMap(([name, value]) =>
        MODES.map(([mode, opts]) => [index, name, mode, value, opts] as const),
      ),
    ),
  )('rejects targetRect entry %i = %s in %s mode before drawing', (index, _n, _m, value, opts) => {
    const target: [number, number, number, number] = [0, 0, 16, 16];
    target[index] = value;
    const c = seeded();
    const before = new Uint8Array(c.buffer);
    expect(() => renderSvgPath(c, SQUARE, 'red', [16, 16], target, opts)).toThrow(TARGET_ERROR);
    expect(c.buffer).toEqual(before);
  });

  it('names renderSvgPath for each issue repro, before any pixel changes', () => {
    const d = 'M0 0 L8 0 L8 8 Z';
    const cases: [(c: Canvas) => void, RangeError][] = [
      [(c) => renderSvgPath(c, 'M0 0 L1e999 5 L0 10', 'red'), PATH_ERROR],
      [(c) => renderSvgPath(c, d, 'red', [Number.NaN, 16]), VIEW_BOX_ERROR],
      [(c) => renderSvgPath(c, d, 'red', [Number.POSITIVE_INFINITY, 16]), VIEW_BOX_ERROR],
    ];
    for (const [call, error] of cases) {
      const c = new Canvas(16, 16);
      expect(() => call(c)).toThrow(error);
      expect(litPixels(c)).toEqual([]);
    }
  });

  it('validates every source before resolving the color', () => {
    expect(() => renderSvgPath(seeded(), 'M0 0 L1e999 5 L0 10', 'not-a-color')).toThrow(PATH_ERROR);
    expect(() => renderSvgPath(seeded(), SQUARE, 'not-a-color', [16, Number.NaN])).toThrow(
      VIEW_BOX_ERROR,
    );
    expect(() =>
      renderSvgPath(seeded(), SQUARE, 'not-a-color', [16, 16], [0, Number.NaN, 16, 16]),
    ).toThrow(TARGET_ERROR);
  });

  it('checks the svgViewBox, then the targetRect, then the path', () => {
    const bad = 'M0 0 L1e999 5 L0 10';
    const badTarget: [number, number, number, number] = [0, 0, Number.NaN, 16];
    expect(() => renderSvgPath(seeded(), bad, 'red', [Number.NaN, 16], badTarget)).toThrow(
      VIEW_BOX_ERROR,
    );
    expect(() => renderSvgPath(seeded(), bad, 'red', [16, 16], badTarget)).toThrow(TARGET_ERROR);
  });

  it('rejects a non-finite svgViewBox entry even when the other is zero', () => {
    for (const viewBox of [
      [0, Number.NaN],
      [Number.POSITIVE_INFINITY, 0],
    ] as [number, number][]) {
      expect(() => renderSvgPath(seeded(), SQUARE, 'red', viewBox)).toThrow(VIEW_BOX_ERROR);
    }
  });

  it('draws nothing for a zero svgViewBox dimension without reading the path', () => {
    const c = seeded();
    const before = new Uint8Array(c.buffer);
    renderSvgPath(c, 'M0 0 L1e999 5 L0 10', 'red', [0, 16]);
    expect(c.buffer).toEqual(before);
  });

  it.each(MODES)(
    'still renders a path whose largest coordinate is finite in %s mode',
    (_m, opts) => {
      const c = new Canvas(16);
      renderSvgPath(c, 'M0 0 L1e308 5 L0 10', 'red', [16, 16], undefined, opts);
      expect(litPixels(c).length).toBeGreaterThan(0);
    },
  );
});

describe('renderSvgPath stroke mode', () => {
  const CHEVRON = 'M6,4 L12,10 L6,16';

  it('strokes an outline chevron instead of filling its wedge', () => {
    const stroked = new Canvas(32);
    renderSvgPath(stroked, CHEVRON, [255, 0, 0], [24, 24], [0, 0, 24, 24], { mode: 'stroke' });
    expect(litPixels(stroked)).toEqual([
      '6,4',
      '7,5',
      '8,6',
      '9,7',
      '10,8',
      '11,9',
      '12,10',
      '11,11',
      '10,12',
      '9,13',
      '8,14',
      '7,15',
      '6,16',
    ]);

    const filled = new Canvas(32);
    renderSvgPath(filled, CHEVRON, [255, 0, 0], [24, 24], [0, 0, 24, 24]);
    expect(litPixels(filled)).toHaveLength(30);
    // The wedge interior is fill-only — it is not part of the outline
    expect(filled.getPixel(8, 10)).toEqual([255, 0, 0]);
    expect(stroked.getPixel(8, 10)).toEqual([0, 0, 0]);
  });

  it('renders identical output for the default and an explicit fill mode', () => {
    const implicit = new Canvas(32);
    renderSvgPath(implicit, CHEVRON, [255, 0, 0], [24, 24], [0, 0, 24, 24]);
    const explicit = new Canvas(32);
    renderSvgPath(explicit, CHEVRON, [255, 0, 0], [24, 24], [0, 0, 24, 24], { mode: 'fill' });
    expect(litPixels(explicit)).toEqual(litPixels(implicit));
  });

  it('strokes a closed path back to its start point', () => {
    const c = new Canvas(16);
    renderSvgPath(c, 'M2,2 L5,2 L5,5 Z', [255, 0, 0], [16, 16], [0, 0, 16, 16], { mode: 'stroke' });
    expect(litPixels(c)).toEqual(['2,2', '3,2', '4,2', '5,2', '3,3', '5,3', '4,4', '5,4', '5,5']);
  });
});
