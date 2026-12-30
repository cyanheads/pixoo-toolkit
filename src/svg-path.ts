/**
 * Minimal SVG path parser + rasterizer.
 *
 * Parses SVG path `d` attributes (M/m, L/l, H/h, V/v, Z/z, C/c, S/s, Q/q,
 * T/t, A/a, and implicit lineTo after moveTo) into subpaths, then rasterizes
 * with even-odd scanline fill — multiple subpaths produce holes (donuts,
 * letter counters), matching SVG fill semantics. Outline paths that carry no
 * fill render instead as 1-pixel strokes along each subpath's segments.
 *
 * Cubic and quadratic Béziers (C/c, S/s, Q/q, T/t) are flattened by sampling
 * CURVE_SAMPLES points per segment, with smooth-command control-point
 * reflection. Elliptical arcs (A/a) use adaptive sampling after conversion
 * from SVG endpoint parameters to center parameters. Every curve samples the
 * same points, to the last bit, whichever end it is drawn from, so two paths
 * that share one fill each pixel along it exactly once.
 */

import { Canvas, edgeCrossing } from './canvas.js';
import { type ColorLike, resolveColor } from './color.js';

export interface Point {
  x: number;
  y: number;
}

/** Points sampled per Bézier segment — plenty at Pixoo resolutions. */
const CURVE_SAMPLES = 12;

/**
 * A Bézier's parameter steps by sixteenths, not twelfths: they are exact in
 * binary, so a curve with whole coordinates samples a whole point exactly.
 */
const CURVE_STEP = 1 / 16;
const CURVE_SPAN = CURVE_SAMPLES * CURVE_STEP;

/** Maximum arc-to-chord deviation in output pixels. */
const ARC_FLATNESS = 0.25;

/** Bounds parse output for extremely large source-space radii. */
const MAX_ARC_SAMPLES = 4096;

/** Matches one SVG number, including compact decimals (`.5.5`) and exponents. */
const NUMBER_RE = /[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/g;
const NUMBER_AT_START_RE = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/;

/** Parse arc argument groups while preserving the grammar's one-character flags. */
function parseArcArgs(input: string): number[] {
  const args: number[] = [];
  let offset = 0;

  const skipSeparators = (): void => {
    while (offset < input.length && (input[offset] === ',' || /\s/.test(input[offset]!))) offset++;
  };
  const readNumber = (): number | undefined => {
    skipSeparators();
    const match = input.slice(offset).match(NUMBER_AT_START_RE);
    if (!match) return undefined;
    offset += match[0].length;
    return Number(match[0]);
  };
  const readFlag = (): number | undefined => {
    skipSeparators();
    const value = input[offset];
    if (value !== '0' && value !== '1') return undefined;
    offset++;
    return Number(value);
  };

  while (offset < input.length) {
    skipSeparators();
    if (offset >= input.length) break;
    const rx = readNumber();
    const ry = readNumber();
    const rotation = readNumber();
    const largeArc = readFlag();
    const sweep = readFlag();
    const x = readNumber();
    const y = readNumber();
    if (
      rx === undefined ||
      ry === undefined ||
      rotation === undefined ||
      largeArc === undefined ||
      sweep === undefined ||
      x === undefined ||
      y === undefined
    ) {
      break;
    }
    args.push(rx, ry, rotation, largeArc, sweep, x, y);
  }

  return args;
}

/** Tokenize an SVG path `d` string into commands + coordinate arrays. */
function tokenize(d: string): Array<{ cmd: string; args: number[] }> {
  const tokens: Array<{ cmd: string; args: number[] }> = [];
  const re = /([MmLlHhVvZzCcSsQqTtAa])([^MmLlHhVvZzCcSsQqTtAa]*)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(d)) !== null) {
    const cmd = match[1]!;
    const input = match[2]!;
    tokens.push({
      cmd,
      args:
        cmd === 'A' || cmd === 'a'
          ? parseArcArgs(input)
          : (input.match(NUMBER_RE)?.map(Number) ?? []),
    });
  }
  return tokens;
}

function arcSampleCount(
  sweepAngle: number,
  rx: number,
  ry: number,
  scaleX: number,
  scaleY: number,
): number {
  if (!Number.isFinite(sweepAngle) || sweepAngle === 0) return 1;
  const radius = Math.max(rx, ry) * Math.max(Math.abs(scaleX), Math.abs(scaleY));
  if (radius <= ARC_FLATNESS) return 1;
  if (!Number.isFinite(radius)) return MAX_ARC_SAMPLES;
  const maxAngle = 4 * Math.asin(Math.sqrt(ARC_FLATNESS / radius / 2));
  return Math.min(MAX_ARC_SAMPLES, Math.max(1, Math.ceil(Math.abs(sweepAngle) / maxAngle)));
}

function parseSvgPathSubpathsAtScale(d: string, scaleX: number, scaleY: number): Point[][] {
  const tokens = tokenize(d);
  const subpaths: Point[][] = [];
  let current: Point[] = [];
  let cx = 0,
    cy = 0;
  let subpathStartX = 0,
    subpathStartY = 0;
  // Last control point of the previous C/S (or Q/T) segment, for smooth reflection
  let prevCubicCtrl: Point | null = null;
  let prevQuadCtrl: Point | null = null;

  const endSubpath = (): void => {
    if (current.length > 0) subpaths.push(current);
    current = [];
  };
  /** Ensure the current subpath includes its starting point before a draw command extends it. */
  const begin = (): void => {
    if (current.length === 0) current.push({ x: cx, y: cy });
  };
  const lineTo = (x: number, y: number): void => {
    begin();
    cx = x;
    cy = y;
    current.push({ x, y });
  };
  const cubicTo = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
  ): void => {
    begin();
    const x0 = cx,
      y0 = cy;
    const divisor = CURVE_SPAN * CURVE_SPAN * CURVE_SPAN;
    for (let s = 1; s < CURVE_SAMPLES; s++) {
      const t = s * CURVE_STEP;
      const u = CURVE_SPAN - t;
      // Terms paired from both ends: drawn backwards, the curve does the same arithmetic
      current.push({
        x: (u * u * u * x0 + t * t * t * x3 + 3 * u * t * (u * x1 + t * x2)) / divisor,
        y: (u * u * u * y0 + t * t * t * y3 + 3 * u * t * (u * y1 + t * y2)) / divisor,
      });
    }
    lineTo(x3, y3);
  };
  const quadTo = (x1: number, y1: number, x2: number, y2: number): void => {
    begin();
    const x0 = cx,
      y0 = cy;
    const divisor = CURVE_SPAN * CURVE_SPAN;
    for (let s = 1; s < CURVE_SAMPLES; s++) {
      const t = s * CURVE_STEP;
      const u = CURVE_SPAN - t;
      current.push({
        x: (u * u * x0 + t * t * x2 + 2 * u * t * x1) / divisor,
        y: (u * u * y0 + t * t * y2 + 2 * u * t * y1) / divisor,
      });
    }
    lineTo(x2, y2);
  };
  const arcTo = (
    rxInput: number,
    ryInput: number,
    rotation: number,
    largeArc: boolean,
    sweep: boolean,
    x2: number,
    y2: number,
  ): void => {
    if (cx === x2 && cy === y2) return;

    let rx = Math.abs(rxInput);
    let ry = Math.abs(ryInput);
    if (rx === 0 || ry === 0) {
      lineTo(x2, y2);
      return;
    }

    begin();
    // From the right end (the lower, on a vertical chord), so both directions sample the same
    // points; a half circle's angles then start at 0, where they round least
    const reversed = x2 > cx || (x2 === cx && y2 > cy);
    const [ax, ay, bx, by] = reversed ? [x2, y2, cx, cy] : [cx, cy, x2, y2];
    const clockwise = sweep !== reversed;
    const phi = ((rotation % 360) * Math.PI) / 180;
    const cosPhi = Math.cos(phi);
    const sinPhi = Math.sin(phi);
    const halfDx = (ax - bx) / 2;
    const halfDy = (ay - by) / 2;
    const x1Prime = cosPhi * halfDx + sinPhi * halfDy;
    const y1Prime = -sinPhi * halfDx + cosPhi * halfDy;

    // Keep the endpoint/radius ratios finite without changing the ellipse's aspect ratio.
    const maxNormalizedComponent = Number.MAX_VALUE / 4;
    const radiusScale = Math.max(
      1,
      Math.abs(x1Prime) / (rx * maxNormalizedComponent),
      Math.abs(y1Prime) / (ry * maxNormalizedComponent),
    );
    if (!Number.isFinite(radiusScale)) {
      lineTo(x2, y2);
      return;
    }
    rx *= radiusScale;
    ry *= radiusScale;

    let normalizedX = x1Prime / rx;
    let normalizedY = y1Prime / ry;
    let normalizedDistance = Math.hypot(normalizedX, normalizedY);
    if (!Number.isFinite(normalizedDistance) || normalizedDistance === 0) {
      lineTo(x2, y2);
      return;
    }
    if (normalizedDistance > 1) {
      rx *= normalizedDistance;
      ry *= normalizedDistance;
      normalizedX /= normalizedDistance;
      normalizedY /= normalizedDistance;
      normalizedDistance = 1;
    }

    const centerDirection = largeArc === clockwise ? -1 : 1;
    const centerMagnitude = Math.sqrt(Math.max(0, 1 - Math.min(normalizedDistance, 1) ** 2));
    const centerXPrime =
      centerDirection * rx * (normalizedY / normalizedDistance) * centerMagnitude;
    const centerYPrime =
      -centerDirection * ry * (normalizedX / normalizedDistance) * centerMagnitude;
    const centerX = cosPhi * centerXPrime - sinPhi * centerYPrime + (ax + bx) / 2;
    const centerY = sinPhi * centerXPrime + cosPhi * centerYPrime + (ay + by) / 2;

    const startX = (x1Prime - centerXPrime) / rx;
    const startY = (y1Prime - centerYPrime) / ry;
    const endX = (-x1Prime - centerXPrime) / rx;
    const endY = (-y1Prime - centerYPrime) / ry;
    const startAngle = Math.atan2(startY, startX);
    let sweepAngle = Math.atan2(startX * endY - startY * endX, startX * endX + startY * endY);
    if (!clockwise && sweepAngle > 0) sweepAngle -= Math.PI * 2;
    if (clockwise && sweepAngle < 0) sweepAngle += Math.PI * 2;

    const samples = arcSampleCount(sweepAngle, rx, ry, scaleX, scaleY);
    for (let s = 1; s < samples; s++) {
      const angle = startAngle + (sweepAngle * (reversed ? samples - s : s)) / samples;
      const cosAngle = Math.cos(angle);
      const sinAngle = Math.sin(angle);
      current.push({
        x: centerX + rx * cosAngle * cosPhi - ry * sinAngle * sinPhi,
        y: centerY + rx * cosAngle * sinPhi + ry * sinAngle * cosPhi,
      });
    }
    lineTo(x2, y2);
  };

  for (const { cmd, args } of tokens) {
    switch (cmd) {
      case 'M':
      case 'm': {
        const abs = cmd === 'M';
        endSubpath();
        if (args.length >= 2) {
          cx = abs ? args[0]! : cx + args[0]!;
          cy = abs ? args[1]! : cy + args[1]!;
          subpathStartX = cx;
          subpathStartY = cy;
          current.push({ x: cx, y: cy });
          // Implicit lineTo for remaining pairs
          for (let i = 2; i + 1 < args.length; i += 2) {
            cx = abs ? args[i]! : cx + args[i]!;
            cy = abs ? args[i + 1]! : cy + args[i + 1]!;
            current.push({ x: cx, y: cy });
          }
        }
        break;
      }
      case 'L':
      case 'l': {
        const abs = cmd === 'L';
        for (let i = 0; i + 1 < args.length; i += 2) {
          lineTo(abs ? args[i]! : cx + args[i]!, abs ? args[i + 1]! : cy + args[i + 1]!);
        }
        break;
      }
      case 'H':
      case 'h':
        for (const a of args) lineTo(cmd === 'H' ? a : cx + a, cy);
        break;
      case 'V':
      case 'v':
        for (const a of args) lineTo(cx, cmd === 'V' ? a : cy + a);
        break;
      case 'Z':
      case 'z':
        if (current.length > 0) {
          cx = subpathStartX;
          cy = subpathStartY;
          current.push({ x: cx, y: cy });
          endSubpath();
        }
        break;
      case 'C':
      case 'c': {
        const abs = cmd === 'C';
        for (let i = 0; i + 5 < args.length; i += 6) {
          const c2x = abs ? args[i + 2]! : cx + args[i + 2]!;
          const c2y = abs ? args[i + 3]! : cy + args[i + 3]!;
          cubicTo(
            abs ? args[i]! : cx + args[i]!,
            abs ? args[i + 1]! : cy + args[i + 1]!,
            c2x,
            c2y,
            abs ? args[i + 4]! : cx + args[i + 4]!,
            abs ? args[i + 5]! : cy + args[i + 5]!,
          );
          prevCubicCtrl = { x: c2x, y: c2y };
        }
        break;
      }
      case 'S':
      case 's': {
        const abs = cmd === 'S';
        for (let i = 0; i + 3 < args.length; i += 4) {
          // Reflect the previous cubic control point; fall back to the current point
          const c1x = prevCubicCtrl ? 2 * cx - prevCubicCtrl.x : cx;
          const c1y = prevCubicCtrl ? 2 * cy - prevCubicCtrl.y : cy;
          const c2x = abs ? args[i]! : cx + args[i]!;
          const c2y = abs ? args[i + 1]! : cy + args[i + 1]!;
          cubicTo(
            c1x,
            c1y,
            c2x,
            c2y,
            abs ? args[i + 2]! : cx + args[i + 2]!,
            abs ? args[i + 3]! : cy + args[i + 3]!,
          );
          prevCubicCtrl = { x: c2x, y: c2y };
        }
        break;
      }
      case 'Q':
      case 'q': {
        const abs = cmd === 'Q';
        for (let i = 0; i + 3 < args.length; i += 4) {
          const c1x = abs ? args[i]! : cx + args[i]!;
          const c1y = abs ? args[i + 1]! : cy + args[i + 1]!;
          quadTo(
            c1x,
            c1y,
            abs ? args[i + 2]! : cx + args[i + 2]!,
            abs ? args[i + 3]! : cy + args[i + 3]!,
          );
          prevQuadCtrl = { x: c1x, y: c1y };
        }
        break;
      }
      case 'T':
      case 't': {
        const abs = cmd === 'T';
        for (let i = 0; i + 1 < args.length; i += 2) {
          // Explicit annotations break the c1x -> prevQuadCtrl -> c1x inference cycle
          const c1x: number = prevQuadCtrl ? 2 * cx - prevQuadCtrl.x : cx;
          const c1y: number = prevQuadCtrl ? 2 * cy - prevQuadCtrl.y : cy;
          quadTo(c1x, c1y, abs ? args[i]! : cx + args[i]!, abs ? args[i + 1]! : cy + args[i + 1]!);
          prevQuadCtrl = { x: c1x, y: c1y };
        }
        break;
      }
      case 'A':
      case 'a': {
        const abs = cmd === 'A';
        for (let i = 0; i + 6 < args.length; i += 7) {
          arcTo(
            args[i]!,
            args[i + 1]!,
            args[i + 2]!,
            args[i + 3] === 1,
            args[i + 4] === 1,
            abs ? args[i + 5]! : cx + args[i + 5]!,
            abs ? args[i + 6]! : cy + args[i + 6]!,
          );
        }
        break;
      }
      default:
        break;
    }
    // Smooth reflection only chains off the matching curve type (SVG spec)
    if (cmd !== 'C' && cmd !== 'c' && cmd !== 'S' && cmd !== 's') prevCubicCtrl = null;
    if (cmd !== 'Q' && cmd !== 'q' && cmd !== 'T' && cmd !== 't') prevQuadCtrl = null;
  }
  endSubpath();

  return subpaths;
}

/**
 * Parse an SVG path into subpaths — one point ring per M/m or Z/z boundary.
 * Rings are NOT explicitly closed unless the path used Z/z; the fill
 * functions close each ring implicitly, per SVG fill semantics.
 */
export function parseSvgPathSubpaths(d: string): Point[][] {
  return parseSvgPathSubpathsAtScale(d, 1, 1);
}

/**
 * Parse an SVG path into a flat point list (subpaths concatenated).
 * For filling multi-subpath paths, prefer `parseSvgPathSubpaths` — the flat
 * list loses subpath boundaries.
 */
export function parseSvgPath(d: string): Point[] {
  return parseSvgPathSubpaths(d).flat();
}

/**
 * Reject a non-finite coordinate in any point of any ring, rings too short to
 * draw included, naming the function the caller invoked rather than the
 * canvas method it delegates to.
 */
function assertFinitePoints(
  subpaths: readonly (readonly Point[])[],
  method: 'fillSubpaths' | 'fillPolygon' | 'strokeSubpaths',
): void {
  for (const ring of subpaths) {
    for (const { x, y } of ring) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        throw new RangeError(`${method} point coordinates must be finite`);
      }
    }
  }
}

/**
 * Even-odd scanline fill across one or more point rings.
 * Each ring is implicitly closed (last point connects back to the first),
 * so unclosed paths fill like their Z-terminated equivalents. Overlapping
 * rings produce holes, per SVG even-odd fill semantics.
 *
 * A pixel is filled when its center lies inside, on half-open spans along
 * both axes — a crossing at the center's own coordinate counts on the top and
 * left edges only — so `M0 0H4V4H0Z` fills the 4×4 pixels `fillRect(0, 0,
 * 4, 4)` does, and exactly one of two paths sharing an edge paints a pixel on it.
 *
 * @throws {RangeError} When a coordinate of any point in any ring is not
 *   finite — before the color resolves.
 */
export function fillSubpaths(canvas: Canvas, subpaths: readonly Point[][], color: ColorLike): void {
  assertFinitePoints(subpaths, 'fillSubpaths');
  const rings = subpaths.filter((ring) => ring.length >= 3);
  if (rings.length === 0) return;
  const rgb = resolveColor(color);

  // Find bounding box
  let minY = Infinity,
    maxY = -Infinity;
  for (const ring of rings) {
    for (const p of ring) {
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }

  const yStart = Math.max(0, Math.floor(minY));
  const yEnd = Math.min(canvas.height - 1, Math.ceil(maxY));

  for (let y = yStart; y <= yEnd; y++) {
    const scanY = y + 0.5;
    const intersections: number[] = [];

    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!;
        const b = ring[(i + 1) % ring.length]!; // modulo edge implicitly closes the ring

        // Measured from the upper end, so a path drawing the edge either way gets the same crossing
        const [top, bottom] = a.y < b.y ? [a, b] : [b, a];
        if (top.y <= scanY && bottom.y > scanY) {
          intersections.push(edgeCrossing(scanY, top.y, top.x, bottom.y, bottom.x));
        }
      }
    }

    intersections.sort((m, n) => m - n);

    // Fill the pixels whose centers x + ½ fall in [left, right) of each pair
    for (let i = 0; i + 1 < intersections.length; i += 2) {
      const xStart = Math.max(0, Math.ceil(intersections[i]! - 0.5));
      const xEnd = Math.min(canvas.width, Math.ceil(intersections[i + 1]! - 0.5));
      if (xEnd > xStart) canvas.drawLineH(xStart, y, xEnd - xStart, rgb);
    }
  }
}

/**
 * Scanline fill a single polygon ring (implicitly closed) onto a canvas.
 *
 * @throws {RangeError} When a coordinate of any point is not finite — before
 *   the color resolves.
 */
export function fillPolygon(canvas: Canvas, points: Point[], color: ColorLike): void {
  assertFinitePoints([points], 'fillPolygon');
  fillSubpaths(canvas, [points], color);
}

/**
 * Draw the outline of one or more point rings as 1-pixel lines.
 *
 * Unlike `fillSubpaths`, a ring is NOT implicitly closed — only `i` to `i + 1`
 * edges are drawn, so an open path keeps its ends apart instead of growing a
 * spurious segment from its end back to its start. A `Z`/`z`-terminated path
 * needs no special case: the parser repeats the subpath's start point as the
 * ring's last point, so the closing segment falls out of the same walk. Rings
 * of fewer than 2 points have no segment to draw and are skipped.
 *
 * Stroke width, joins, caps, and dashes are not interpreted: every segment is
 * a 1-pixel `drawLine`.
 *
 * @throws {RangeError} When a coordinate of any point in any ring is not
 *   finite — before the color resolves or any segment is drawn.
 */
export function strokeSubpaths(
  canvas: Canvas,
  subpaths: readonly Point[][],
  color: ColorLike,
): void {
  assertFinitePoints(subpaths, 'strokeSubpaths');
  const rgb = resolveColor(color);
  for (const ring of subpaths) {
    for (let i = 0; i + 1 < ring.length; i++) {
      const a = ring[i]!;
      const b = ring[i + 1]!;
      canvas.drawLine(a.x, a.y, b.x, b.y, rgb);
    }
  }
}

/** Rendering options for `renderSvgPath`. */
export interface RenderSvgPathOptions {
  /**
   * `fill` (default) rasterizes with even-odd scanline fill; `stroke` draws the
   * path's segments as 1-pixel lines, for `fill="none"` outline icons.
   */
  mode?: 'fill' | 'stroke';
}

/**
 * Render an SVG path onto a canvas, scaled and translated. A zero `svgViewBox`
 * width or height draws nothing, and the path is not read.
 *
 * @param svgViewBox - Original SVG viewBox dimensions [width, height]
 * @param targetRect - Where to render on canvas [x, y, width, height]
 * @param options - Selects fill (default) or stroke rendering
 * @throws {RangeError} When an `svgViewBox` or `targetRect` entry is not
 *   finite, or a coordinate of the path is not finite as parsed or once
 *   scaled into `targetRect` — before the color resolves or anything is drawn.
 */
export function renderSvgPath(
  canvas: Canvas,
  d: string,
  color: ColorLike,
  svgViewBox: [number, number] = [16, 16],
  targetRect?: [number, number, number, number],
  options?: RenderSvgPathOptions,
): void {
  if (!svgViewBox.every(Number.isFinite)) {
    throw new RangeError('renderSvgPath svgViewBox dimensions must be finite');
  }
  const [tx, ty, tw, th] = targetRect ?? [0, 0, canvas.width, canvas.height];
  if (![tx, ty, tw, th].every(Number.isFinite)) {
    throw new RangeError('renderSvgPath targetRect coordinates and dimensions must be finite');
  }
  const [vw, vh] = svgViewBox;
  if (vw === 0 || vh === 0) return;
  const subpaths = parseSvgPathSubpathsAtScale(d, tw / vw, th / vh);

  const scaled = subpaths.map((ring) =>
    ring.map((p) => ({
      x: tx + (p.x / vw) * tw,
      y: ty + (p.y / vh) * th,
    })),
  );
  if (!scaled.every((ring) => ring.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)))) {
    throw new RangeError('renderSvgPath path coordinates must be finite');
  }

  const render = options?.mode === 'stroke' ? strokeSubpaths : fillSubpaths;
  render(canvas, scaled, color);
}
