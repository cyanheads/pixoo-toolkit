import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import sharp from 'sharp';
import { describe, it, expect } from 'vitest';
import {
  canvasToPng,
  encodeAnimationGif,
  saveAnimationGif,
  saveAnimationPngs,
  savePng,
} from '../src/preview.js';
import { Canvas } from '../src/canvas.js';
import type { RGB } from '../src/color.js';

function readGifDimensions(gif: Uint8Array): {
  screen: [number, number];
  frames: Array<[number, number]>;
} {
  const readU16 = (offset: number) => gif[offset]! | (gif[offset + 1]! << 8);
  const screen: [number, number] = [readU16(6), readU16(8)];
  const frames: Array<[number, number]> = [];
  const globalTableSize = gif[10]! & 0x80 ? 3 * 2 ** ((gif[10]! & 0x07) + 1) : 0;
  let offset = 13 + globalTableSize;

  const skipSubBlocks = (): void => {
    while (gif[offset] !== 0) offset += gif[offset]! + 1;
    offset++;
  };

  while (offset < gif.length) {
    const marker = gif[offset++]!;
    if (marker === 0x3b) break;
    if (marker === 0x21) {
      offset++; // extension label
      skipSubBlocks();
      continue;
    }
    if (marker !== 0x2c) throw new Error(`Unexpected GIF block marker 0x${marker.toString(16)}`);

    frames.push([readU16(offset + 4), readU16(offset + 6)]);
    const localTableSize = gif[offset + 8]! & 0x80 ? 3 * 2 ** ((gif[offset + 8]! & 0x07) + 1) : 0;
    offset += 9 + localTableSize;
    offset++; // LZW minimum code size
    skipSubBlocks();
  }

  return { screen, frames };
}

interface DecodedPng {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  channels: number;
  /** Inflated IDAT stream — one filter byte per row followed by the row's samples. */
  raw: Uint8Array;
  filterBytes: number[];
  pixel: (x: number, y: number) => number[];
}

/** Parse a PNG down to its inflated pixel bytes — no decoding shortcuts. */
function decodePng(png: Uint8Array): DecodedPng {
  const readU32 = (offset: number) =>
    ((png[offset]! << 24) >>> 0) +
    (png[offset + 1]! << 16) +
    (png[offset + 2]! << 8) +
    png[offset + 3]!;

  const idat: Uint8Array[] = [];
  let offset = 8; // PNG signature
  let ihdr: Uint8Array | undefined;
  while (offset < png.length) {
    const length = readU32(offset);
    const type = String.fromCharCode(
      png[offset + 4]!,
      png[offset + 5]!,
      png[offset + 6]!,
      png[offset + 7]!,
    );
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') ihdr = data;
    if (type === 'IDAT') idat.push(data);
    offset += 12 + length;
  }
  if (!ihdr) throw new Error('PNG has no IHDR chunk');

  const width = readU32(16);
  const height = readU32(20);
  const colorType = ihdr[9]!;
  const channels = colorType === 6 ? 4 : 3;
  const raw = new Uint8Array(inflateSync(Buffer.concat(idat.map((c) => Buffer.from(c)))));
  const stride = 1 + width * channels;

  return {
    width,
    height,
    bitDepth: ihdr[8]!,
    colorType,
    channels,
    raw,
    filterBytes: Array.from({ length: height }, (_, y) => raw[y * stride]!),
    pixel: (x, y) =>
      Array.from(raw.subarray(y * stride + 1 + x * channels, y * stride + 1 + (x + 1) * channels)),
  };
}

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

async function withTempDir<T>(fn: (directory: string) => Promise<T>): Promise<T> {
  const directory = await mkdtemp(join(tmpdir(), 'pixoo-toolkit-preview-'));
  try {
    return await fn(directory);
  } finally {
    await rm(directory, { recursive: true });
  }
}

/**
 * Non-trivial canvas mixing opaque fills with the exact pair #33 names: a
 * half-transparent white pixel at (3,12) and an opaque mid-grey at (4,12).
 */
function figureCanvas(): Canvas {
  return new Canvas(16)
    .fillRect(0, 0, 16, 8, [10, 20, 30])
    .fillCircle(8, 4, 3, 'red')
    .blendPixel(3, 12, 'white', 0.5)
    .setPixel(4, 12, [128, 128, 128]);
}

const INVALID_SCALES = [0, -1, 1.5, NaN, Infinity, -Infinity];

describe('canvasToPng', () => {
  it('produces valid PNG signature', () => {
    const c = new Canvas();
    const png = canvasToPng(c);
    // PNG magic bytes: 137 80 78 71 13 10 26 10
    expect(png[0]).toBe(137);
    expect(png[1]).toBe(80); // P
    expect(png[2]).toBe(78); // N
    expect(png[3]).toBe(71); // G
    expect(png[4]).toBe(13);
    expect(png[5]).toBe(10);
    expect(png[6]).toBe(26);
    expect(png[7]).toBe(10);
  });

  it('contains IHDR chunk with correct dimensions', () => {
    const c = new Canvas();
    const png = canvasToPng(c);
    // After 8-byte signature, first chunk is IHDR
    // Chunk: 4 bytes length + 4 bytes type + data + 4 bytes CRC
    // IHDR type at offset 12-15
    const ihdrType = String.fromCharCode(png[12]!, png[13]!, png[14]!, png[15]!);
    expect(ihdrType).toBe('IHDR');
    // Width at offset 16-19 (big-endian u32)
    const width = (png[16]! << 24) | (png[17]! << 16) | (png[18]! << 8) | png[19]!;
    const height = (png[20]! << 24) | (png[21]! << 16) | (png[22]! << 8) | png[23]!;
    expect(width).toBe(64);
    expect(height).toBe(64);
  });

  it('produces larger output with scale > 1', () => {
    const c = new Canvas();
    const png1x = canvasToPng(c, 1);
    const png2x = canvasToPng(c, 2);
    // Scaled PNG should be larger
    expect(png2x.length).toBeGreaterThan(png1x.length);
  });

  it('encodes correct dimensions at scale 4', () => {
    const c = new Canvas();
    const png = canvasToPng(c, 4);
    const width = (png[16]! << 24) | (png[17]! << 16) | (png[18]! << 8) | png[19]!;
    const height = (png[20]! << 24) | (png[21]! << 16) | (png[22]! << 8) | png[23]!;
    expect(width).toBe(256);
    expect(height).toBe(256);
  });

  it('contains IEND chunk', () => {
    const c = new Canvas();
    const png = canvasToPng(c);
    // Last 12 bytes: 4 length (0) + 4 type (IEND) + 4 CRC
    const endOffset = png.length - 8;
    const iendType = String.fromCharCode(
      png[endOffset]!,
      png[endOffset + 1]!,
      png[endOffset + 2]!,
      png[endOffset + 3]!,
    );
    expect(iendType).toBe('IEND');
  });

  it('produces different output for different canvas content', () => {
    const c1 = new Canvas();
    const c2 = new Canvas();
    c2.clear([255, 0, 0]);
    const png1 = canvasToPng(c1);
    const png2 = canvasToPng(c2);
    expect(Buffer.from(png1).equals(Buffer.from(png2))).toBe(false);
  });

  it('returns Uint8Array', () => {
    const c = new Canvas();
    const png = canvasToPng(c);
    expect(png).toBeInstanceOf(Uint8Array);
  });
});

describe('encodeAnimationGif', () => {
  it('encodes complete frames with the canvas dimensions', () => {
    const first = new Canvas().clear([255, 0, 0]);
    const second = new Canvas().clear([0, 0, 255]);

    const gif = encodeAnimationGif([first, second], 100, 1);

    expect(String.fromCharCode(...gif.subarray(0, 6))).toBe('GIF89a');
    expect(gif[6]! | (gif[7]! << 8)).toBe(64);
    expect(gif[8]! | (gif[9]! << 8)).toBe(64);
    expect(gif.at(-1)).toBe(0x3b);
  });

  it.each([
    [16, 64, 1],
    [64, 16, 1],
    [16, 64, 2],
    [64, 16, 2],
  ] as const)('rejects mixed %i then %i frames at scale %i', (firstSize, secondSize, scale) => {
    const encode = () =>
      encodeAnimationGif([new Canvas(firstSize), new Canvas(secondSize)], 100, scale);
    expect(encode).toThrow(RangeError);
    expect(encode).toThrow(
      `Animation frame 1 is ${secondSize}x${secondSize}; expected ${firstSize}x${firstSize}`,
    );
  });

  it.each([
    [16, 1],
    [16, 2],
    [32, 1],
    [32, 2],
    [64, 1],
    [64, 2],
  ] as const)('keeps %i frame dimensions at scale %i', (size, scale) => {
    const gif = encodeAnimationGif([new Canvas(size), new Canvas(size)], 100, scale);
    const dimensions = readGifDimensions(gif);
    const expected = size * scale;

    expect(dimensions.screen).toEqual([expected, expected]);
    expect(dimensions.frames).toEqual([
      [expected, expected],
      [expected, expected],
    ]);
  });

  it.each([
    [320, 7, 2],
    [7, 320, 3],
    [1, 1, 1],
  ] as const)('keeps %i×%i frame dimensions at scale %i', (width, height, scale) => {
    const gif = encodeAnimationGif(
      [new Canvas(width, height), new Canvas(width, height)],
      100,
      scale,
    );
    const dimensions = readGifDimensions(gif);

    expect(dimensions.screen).toEqual([width * scale, height * scale]);
    expect(dimensions.frames).toEqual([
      [width * scale, height * scale],
      [width * scale, height * scale],
    ]);
  });

  // Each case stays a few MB even unguarded, so a regression fails fast instead of allocating.
  it.each([
    [4096, 1, 16, '65536x16'],
    [1, 4096, 16, '16x65536'],
    [2048, 2, 33, '67584x66'],
  ] as const)(
    'rejects a %i×%i frame at scale %i — GIF dimensions are 16-bit',
    (width, height, scale, output) => {
      const encode = () => encodeAnimationGif([new Canvas(width, height)], 100, scale);
      expect(encode).toThrow(RangeError);
      expect(encode).toThrow(
        `GIF dimensions are 16-bit: ${width}x${height} frames at scale ${scale} would be ${output}; the limit is 65535 per side`,
      );
    },
  );

  it('accepts the largest scale that fits 16 bits', () => {
    const gif = readGifDimensions(encodeAnimationGif([new Canvas(4096, 1)], 100, 15));
    expect(gif.screen).toEqual([61440, 15]);
  });

  it('does not create a destination for an oversized GIF', async () => {
    await withTempDir(async (directory) => {
      const path = join(directory, 'wide.gif');
      await expect(saveAnimationGif([new Canvas(4096, 1)], path, 100, 16)).rejects.toThrow(
        RangeError,
      );
      await expect(stat(path)).rejects.toMatchObject({ code: 'ENOENT' });
    });
  });

  describe('colors', () => {
    /** Each frame's RGB bytes as sharp decodes the GIF. */
    async function decodeFrames(gif: Uint8Array): Promise<Buffer[]> {
      const { data, info } = await sharp(gif, { animated: true })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const bytes = info.width * (info.pageHeight ?? info.height) * 3;
      return Array.from({ length: data.length / bytes }, (_, k) =>
        data.subarray(k * bytes, (k + 1) * bytes),
      );
    }

    /** The frame's flattened RGB, each pixel repeated `scale` times along both axes. */
    function enlarged(frame: Canvas, scale: number): Buffer {
      const out: number[] = [];
      const rgb = frame.toRgbBuffer();
      for (let y = 0; y < frame.height * scale; y++) {
        for (let x = 0; x < frame.width * scale; x++) {
          const p = (Math.floor(y / scale) * frame.width + Math.floor(x / scale)) * 3;
          out.push(rgb[p]!, rgb[p + 1]!, rgb[p + 2]!);
        }
      }
      return Buffer.from(out);
    }

    function paint(color: (x: number, y: number) => RGB): Canvas {
      const c = new Canvas();
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) c.setPixel(x, y, color(x, y));
      return c;
    }

    const distinct = (rgb: Buffer): number => {
      const seen = new Set<number>();
      for (let i = 0; i < rgb.length; i += 3) seen.add(rgb.readUIntBE(i, 3));
      return seen.size;
    };

    it.each([1, 2, 8])(
      'keeps every pixel of frames within maxColors colors exact at scale %i',
      async (scale) => {
        const frames = [
          // 256 dark colors, neighbours one level apart
          paint((x, y) => [x >> 2, y >> 2, 0]),
          paint((x) => [x, x, x]),
          new Canvas().blit(figureCanvas(), 5, 9),
        ];
        const decoded = await decodeFrames(encodeAnimationGif(frames, 100, scale));

        expect(decoded).toHaveLength(3);
        decoded.forEach((rgb, k) => {
          expect(rgb.equals(enlarged(frames[k]!, scale))).toBe(true);
        });
      },
    );

    it('spends the whole palette on a dark frame of 1024 colors, one level off at most', async () => {
      const frame = paint((x, y) => [x >> 1, y >> 1, 0]);
      const [rgb] = await decodeFrames(encodeAnimationGif([frame], 100, 1));

      expect(distinct(rgb!)).toBe(256);
      const source = frame.toRgbBuffer();
      const worst = source.reduce((max, v, i) => Math.max(max, Math.abs(v - rgb![i]!)), 0);
      expect(worst).toBeLessThanOrEqual(1);
    });

    it('holds a frame to maxColors', async () => {
      const halves = new Canvas().clear('black').fillRect(0, 0, 32, 64, 'white');
      const [one] = await decodeFrames(encodeAnimationGif([halves], 100, 1, 1));
      const [two] = await decodeFrames(encodeAnimationGif([halves], 100, 1, 2));

      expect([...new Set(one!)]).toEqual([128]);
      expect(two!.equals(enlarged(halves, 1))).toBe(true);
    });
  });

  it.each([
    [0, 0],
    [104, 10],
    [655350, 0xffff],
  ] as const)('stores a %i ms speed as %i centiseconds', (speed, centiseconds) => {
    const gif = encodeAnimationGif([new Canvas(4)], speed, 1);
    const gce = gif.findIndex((b, i) => b === 0x21 && gif[i + 1] === 0xf9 && gif[i + 2] === 4);
    expect(gif[gce + 4]! | (gif[gce + 5]! << 8)).toBe(centiseconds);
  });

  it.each([-1, 655351, Number.NaN, Number.POSITIVE_INFINITY])('rejects speed %s', (speed) => {
    expect(() => encodeAnimationGif([new Canvas(4)], speed, 1)).toThrow(
      new RangeError(`encodeAnimationGif speed must be a delay from 0 to 655350 ms; got ${speed}`),
    );
  });

  it.each([0, 257, 2.5, Number.NaN])('rejects maxColors %s', (maxColors) => {
    expect(() => encodeAnimationGif([new Canvas(4)], 100, 1, maxColors)).toThrow(
      new RangeError(
        `encodeAnimationGif maxColors must be an integer from 1 to 256; got ${maxColors}`,
      ),
    );
  });

  it('rejects a bad speed or maxColors in saveAnimationGif without writing a file', async () => {
    await withTempDir(async (directory) => {
      const path = join(directory, 'animation.gif');
      await expect(saveAnimationGif([new Canvas(4)], path, -10, 1)).rejects.toThrow(
        'saveAnimationGif speed must be a delay from 0 to 655350 ms; got -10',
      );
      await expect(saveAnimationGif([new Canvas(4)], path, 100, 1, 300)).rejects.toThrow(
        'saveAnimationGif maxColors must be an integer from 1 to 256; got 300',
      );
      await expect(stat(path)).rejects.toMatchObject({ code: 'ENOENT' });
    });
  });

  it('keeps the existing empty-frame error', () => {
    expect(() => encodeAnimationGif([], 100, 1)).toThrow(
      new Error('encodeAnimationGif requires at least one frame'),
    );
  });

  it('does not create a destination for mixed-size frames', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'pixoo-toolkit-gif-'));
    const path = join(directory, 'animation.gif');
    try {
      await expect(
        saveAnimationGif([new Canvas(16), new Canvas(64)], path, 100, 1),
      ).rejects.toThrow('Animation frame 1 is 64x64; expected 16x16');
      await expect(stat(path)).rejects.toMatchObject({ code: 'ENOENT' });
    } finally {
      await rm(directory, { recursive: true });
    }
  });

  it('does not overwrite a destination for mixed-size frames', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'pixoo-toolkit-gif-'));
    const path = join(directory, 'animation.gif');
    const original = Buffer.from('existing file');
    try {
      await writeFile(path, original);
      await expect(
        saveAnimationGif([new Canvas(16), new Canvas(64)], path, 100, 2),
      ).rejects.toThrow('Animation frame 1 is 64x64; expected 16x16');
      expect(await readFile(path)).toEqual(original);
    } finally {
      await rm(directory, { recursive: true });
    }
  });
});

describe('canvasToPng default RGB output', () => {
  it('encodes the recorded RGB byte stream', () => {
    const decoded = decodePng(canvasToPng(figureCanvas()));

    expect(decoded.colorType).toBe(2);
    expect(decoded.bitDepth).toBe(8);
    expect(decoded.width).toBe(16);
    expect(decoded.height).toBe(16);
    expect(decoded.channels).toBe(3);
    expect(decoded.raw.length).toBe(16 * (1 + 16 * 3));
    expect(decoded.filterBytes).toEqual(Array(16).fill(0));
    expect(sha256(decoded.raw)).toBe(
      'e381da5ad8c16a08cb1433ad88bf3698be4871cdd6b75b7c64264dbd103476b8',
    );
  });

  it('keeps flattening alpha over black', () => {
    const decoded = decodePng(canvasToPng(figureCanvas()));

    expect(decoded.pixel(0, 0)).toEqual([10, 20, 30]);
    expect(decoded.pixel(8, 4)).toEqual([255, 0, 0]);
    // Untouched pixels flatten to the unlit LED.
    expect(decoded.pixel(0, 15)).toEqual([0, 0, 0]);
  });

  it('renders a half-transparent white pixel identically to an opaque mid-grey', () => {
    const decoded = decodePng(canvasToPng(figureCanvas()));

    expect(decoded.pixel(3, 12)).toEqual([128, 128, 128]);
    expect(decoded.pixel(3, 12)).toEqual(decoded.pixel(4, 12));
  });

  it('encodes the recorded RGB byte stream at scale 4', () => {
    const decoded = decodePng(canvasToPng(figureCanvas(), 4));

    expect(decoded.colorType).toBe(2);
    expect(decoded.width).toBe(64);
    expect(decoded.height).toBe(64);
    expect(decoded.raw.length).toBe(64 * (1 + 64 * 3));
    expect(sha256(decoded.raw)).toBe(
      '4528680ac4bd6214ec8aa52a3b17eae182f85924181db170f8abaace330bc6aa',
    );
  });
});

describe('canvasToPng alpha mode', () => {
  it('encodes RGBA color type 6 with a 4-channel stride', () => {
    const decoded = decodePng(canvasToPng(figureCanvas(), 1, { alpha: true }));

    expect(decoded.colorType).toBe(6);
    expect(decoded.bitDepth).toBe(8);
    expect(decoded.width).toBe(16);
    expect(decoded.height).toBe(16);
    expect(decoded.raw.length).toBe(16 * (1 + 16 * 4));
    expect(decoded.filterBytes).toEqual(Array(16).fill(0));
  });

  it('preserves a half-transparent pixel through the round trip', () => {
    const decoded = decodePng(canvasToPng(figureCanvas(), 1, { alpha: true }));

    expect(decoded.pixel(3, 12)).toEqual([255, 255, 255, 128]);
    expect(decoded.pixel(4, 12)).toEqual([128, 128, 128, 255]);
    expect(decoded.pixel(0, 0)).toEqual([10, 20, 30, 255]);
    // Never-drawn pixels stay fully transparent rather than flattening to black.
    expect(decoded.pixel(0, 15)).toEqual([0, 0, 0, 0]);
  });

  it('distinguishes the pixels the default mode collapses', () => {
    const flattened = decodePng(canvasToPng(figureCanvas()));
    const rgba = decodePng(canvasToPng(figureCanvas(), 1, { alpha: true }));

    expect(flattened.pixel(3, 12)).toEqual(flattened.pixel(4, 12));
    expect(rgba.pixel(3, 12)).not.toEqual(rgba.pixel(4, 12));
  });

  it('upscales all four channels', () => {
    const decoded = decodePng(canvasToPng(figureCanvas(), 3, { alpha: true }));

    expect(decoded.colorType).toBe(6);
    expect(decoded.width).toBe(48);
    expect(decoded.height).toBe(48);
    expect(decoded.raw.length).toBe(48 * (1 + 48 * 4));
    for (const [x, y] of [
      [9, 36],
      [11, 38],
    ] as const) {
      expect(decoded.pixel(x, y)).toEqual([255, 255, 255, 128]);
    }
    expect(decoded.pixel(12, 36)).toEqual([128, 128, 128, 255]);
  });

  it('leaves the default output untouched when alpha is not requested', () => {
    const implicit = canvasToPng(figureCanvas());
    const explicit = canvasToPng(figureCanvas(), 1, { alpha: false });

    expect(Buffer.from(explicit).equals(Buffer.from(implicit))).toBe(true);
  });

  it('writes an RGBA file through savePng', async () => {
    await withTempDir(async (directory) => {
      const path = join(directory, 'alpha.png');
      await savePng(figureCanvas(), path, 1, { alpha: true });
      const decoded = decodePng(new Uint8Array(await readFile(path)));

      expect(decoded.colorType).toBe(6);
      expect(decoded.pixel(3, 12)).toEqual([255, 255, 255, 128]);
    });
  });

  it('writes a flattened RGB file through savePng by default', async () => {
    await withTempDir(async (directory) => {
      const path = join(directory, 'device.png');
      await savePng(figureCanvas(), path, 1);
      const decoded = decodePng(new Uint8Array(await readFile(path)));

      expect(decoded.colorType).toBe(2);
      expect(decoded.pixel(3, 12)).toEqual([128, 128, 128]);
    });
  });
});

describe('scale validation', () => {
  it.each(INVALID_SCALES)('canvasToPng rejects scale %s', (scale) => {
    const encode = () => canvasToPng(new Canvas(16), scale);
    expect(encode).toThrow(RangeError);
    expect(encode).toThrow('canvasToPng scale must be a positive integer');
  });

  it.each(INVALID_SCALES)('encodeAnimationGif rejects scale %s', (scale) => {
    const encode = () => encodeAnimationGif([new Canvas(16)], 100, scale);
    expect(encode).toThrow(RangeError);
    expect(encode).toThrow('encodeAnimationGif scale must be a positive integer');
  });

  it.each(INVALID_SCALES)('savePng rejects scale %s without writing a file', async (scale) => {
    await withTempDir(async (directory) => {
      const path = join(directory, 'frame.png');
      await expect(savePng(new Canvas(16), path, scale)).rejects.toThrow(RangeError);
      await expect(savePng(new Canvas(16), path, scale)).rejects.toThrow(
        'savePng scale must be a positive integer',
      );
      await expect(stat(path)).rejects.toMatchObject({ code: 'ENOENT' });
    });
  });

  it.each(INVALID_SCALES)(
    'saveAnimationGif rejects scale %s without writing a file',
    async (scale) => {
      await withTempDir(async (directory) => {
        const path = join(directory, 'animation.gif');
        await expect(saveAnimationGif([new Canvas(16)], path, 100, scale)).rejects.toThrow(
          RangeError,
        );
        await expect(saveAnimationGif([new Canvas(16)], path, 100, scale)).rejects.toThrow(
          'saveAnimationGif scale must be a positive integer',
        );
        await expect(stat(path)).rejects.toMatchObject({ code: 'ENOENT' });
      });
    },
  );

  it.each(INVALID_SCALES)(
    'saveAnimationPngs inherits the savePng guard for scale %s',
    async (scale) => {
      await withTempDir(async (directory) => {
        const basePath = join(directory, 'frame');
        await expect(
          saveAnimationPngs([new Canvas(16), new Canvas(16)], basePath, scale),
        ).rejects.toThrow('savePng scale must be a positive integer');
        expect(await readdir(directory)).toEqual([]);
      });
    },
  );

  it('does not overwrite an existing file when the scale is invalid', async () => {
    await withTempDir(async (directory) => {
      const path = join(directory, 'frame.png');
      const original = Buffer.from('existing file');
      await writeFile(path, original);
      await expect(savePng(new Canvas(16), path, 0)).rejects.toThrow(RangeError);
      expect(await readFile(path)).toEqual(original);
    });
  });

  it.each([1, 3])('accepts scale %i', (scale) => {
    const decoded = decodePng(canvasToPng(new Canvas(16), scale));
    expect(decoded.width).toBe(16 * scale);
    expect(decoded.height).toBe(16 * scale);

    const gif = readGifDimensions(encodeAnimationGif([new Canvas(16)], 100, scale));
    expect(gif.screen).toEqual([16 * scale, 16 * scale]);
  });

  it('writes files for a valid scale', async () => {
    await withTempDir(async (directory) => {
      const path = join(directory, 'frame.png');
      await savePng(new Canvas(16), path, 2);
      expect(decodePng(new Uint8Array(await readFile(path))).width).toBe(32);

      const paths = await saveAnimationPngs(
        [new Canvas(16), new Canvas(16)],
        join(directory, 'anim'),
        2,
      );
      expect(paths).toHaveLength(2);
      for (const framePath of paths) {
        expect(decodePng(new Uint8Array(await readFile(framePath))).width).toBe(32);
      }
    });
  });
});

/** Output dimensions of each preview export called without a scale. */
async function defaultScaleOutputs(width: number, height: number) {
  const frames = [new Canvas(width, height), new Canvas(width, height)];
  return withTempDir(async (directory) => {
    const pngPath = join(directory, 'frame.png');
    const gifPath = join(directory, 'animation.gif');
    await savePng(frames[0]!, pngPath);
    const framePaths = await saveAnimationPngs(frames, join(directory, 'anim'));
    await saveAnimationGif(frames, gifPath, 100);

    const pngSize = (png: Uint8Array): [number, number] => {
      const { width: w, height: h } = decodePng(png);
      return [w, h];
    };
    return {
      savePng: pngSize(new Uint8Array(await readFile(pngPath))),
      saveAnimationPngs: await Promise.all(
        framePaths.map(async (p) => pngSize(new Uint8Array(await readFile(p)))),
      ),
      encodeAnimationGif: readGifDimensions(encodeAnimationGif(frames, 100)).screen,
      saveAnimationGif: readGifDimensions(new Uint8Array(await readFile(gifPath))).screen,
    };
  });
}

describe('default preview scale', () => {
  // Panels and every canvas up to 512 px per side keep scale 8.
  it.each([
    [16, 16],
    [32, 32],
    [64, 64],
    [320, 7],
    [7, 320],
    [512, 1],
    [1, 512],
  ])('upscales a %i×%i canvas by 8', async (width, height) => {
    const out = await defaultScaleOutputs(width, height);
    const expected = [width * 8, height * 8];

    expect(out).toEqual({
      savePng: expected,
      saveAnimationPngs: [expected, expected],
      encodeAnimationGif: expected,
      saveAnimationGif: expected,
    });
  });

  // floor(4096 / longest side), held to 1–8 — a 4096×4096 canvas saves at 1, not a 3 GB buffer.
  it.each([
    [513, 1, 7],
    [1, 513, 7],
    [600, 2, 6],
    [1000, 3, 4],
    [2048, 1, 2],
    [2049, 1, 1],
    [4096, 1, 1],
    [1, 4096, 1],
  ])('keeps a %i×%i canvas within 4096 px per side at scale %i', async (width, height, scale) => {
    const out = await defaultScaleOutputs(width, height);
    const expected = [width * scale, height * scale];

    expect(out).toEqual({
      savePng: expected,
      saveAnimationPngs: [expected, expected],
      encodeAnimationGif: expected,
      saveAnimationGif: expected,
    });
  });

  it('leaves canvasToPng at scale 1', () => {
    for (const [width, height] of [
      [64, 64],
      [4096, 1],
    ] as const) {
      const { width: w, height: h } = decodePng(canvasToPng(new Canvas(width, height)));
      expect([w, h]).toEqual([width, height]);
    }
  });

  it('honors an explicit scale past the default rule', async () => {
    const wide = new Canvas(4096, 1);
    expect(readGifDimensions(encodeAnimationGif([wide], 100, 3)).screen).toEqual([12288, 3]);
    await withTempDir(async (directory) => {
      const path = join(directory, 'wide.png');
      await savePng(wide, path, 3);
      const { width, height } = decodePng(new Uint8Array(await readFile(path)));
      expect([width, height]).toEqual([12288, 3]);
    });
  });
});
