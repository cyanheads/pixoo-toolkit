# Changelog

All notable changes to this project. Each entry links to its full per-version file in [changelog/](changelog/).

## [0.13.0](changelog/0.13.x/0.13.0.md) — 2026-12-30

Two filled SVG paths that share a curve or arc and draw it in opposite directions give each pixel on it to exactly one path

## [0.12.0](changelog/0.12.x/0.12.0.md) — 2026-12-25

Animated WebP files with an EXIF orientation load upright and in order, animated GIFs keep every color of a frame that fits maxColors, and a straight edge shared by two paths fills exactly once

## [0.11.0](changelog/0.11.x/0.11.0.md) — 2026-11-15 · ⚠️ Breaking

Pushes and GIF playback take turns and can be cancelled with a signal, the client constructor rejects invalid options, and Channel is a const object instead of an enum

## [0.10.0](changelog/0.10.x/0.10.0.md) — 2026-09-26

LED finishing functions (downsample, quantize, panel correction), blend modes for blit(), alpha and stroke width on drawing primitives, BDF fonts, and GIF playback from a URL

## [0.9.0](changelog/0.9.x/0.9.0.md) — 2026-09-26

Canvases of any size up to 4096 px per side, animated GIF and WebP loading, image input from bytes, and a browser-safe /core entry

## [0.8.2](changelog/0.8.x/0.8.2.md) — 2026-08-13

renderSprite() throws on a sprite grid with uneven rows, and every script sizes its client and canvas from PIXOO_SIZE

## [0.8.1](changelog/0.8.x/0.8.1.md) — 2026-08-13

noUncheckedIndexedAccess enabled in tsconfig, with no public API or runtime change

## [0.8.0](changelog/0.8.x/0.8.0.md) — 2026-08-13

SVG outline paths can be stroked, through a stroke mode on renderSvgPath() and the new strokeSubpaths()

## [0.7.12](changelog/0.7.x/0.7.12.md) — 2026-08-13

push() and pushAnimation() throw when a canvas doesn't match the client's size, and the optional minPushInterval spaces out frame sends

## [0.7.11](changelog/0.7.x/0.7.11.md) — 2026-08-13

PNG export can preserve transparency with an alpha option, and PNG and GIF export throw on a scale that is not a positive integer

## [0.7.10](changelog/0.7.x/0.7.10.md) — 2026-08-13

The 3x5 font covers the same printable ASCII as the 5x7 font, including the ? shown for unsupported characters, and p gets its own lowercase form

## [0.7.9](changelog/0.7.x/0.7.9.md) — 2026-08-13

Canvas methods throw on non-finite geometry, fillTriangle() no longer leaves a one-pixel gap, and lerpColor() and dimColor() no longer return NaN channels

## [0.7.8](changelog/0.7.x/0.7.8.md) — 2026-08-13

Agent Skills for wrapup, release, and issue reporting, GitHub community health files, and an engines field for Node >=20.9.0 and Bun >=1.3.0

## [0.7.7](changelog/0.7.x/0.7.7.md) — 2026-08-13

SVG arc commands (A and a) draw elliptical arcs instead of collapsing to straight chords

## [0.7.6](changelog/0.7.x/0.7.6.md) — 2026-08-13

Hex color parsing rejects malformed strings instead of accepting partially valid pairs

## [0.7.5](changelog/0.7.x/0.7.5.md) — 2026-08-13

downsampleSprite() clamps body-color channels to valid RGB bytes, so saturated image colors no longer exceed 255

## [0.7.4](changelog/0.7.x/0.7.4.md) — 2026-08-13

pushAnimation() and animated GIF export reject frames of mixed sizes before sending or writing anything

## [0.7.3](changelog/0.7.x/0.7.3.md) — 2026-08-13

send() keeps its explicit command when params also contains Command, and HTTP retries apply only to 408, 429, 500, 502, 503, and 504

## [0.7.2](changelog/0.7.x/0.7.2.md) — 2026-08-13

drawCircle() rejects NaN and infinite radii instead of hanging

## [0.7.1](changelog/0.7.x/0.7.1.md) — 2026-08-13

drawLine() rejects non-finite endpoints and no longer hangs on extreme off-canvas segments, and scroll() floors fractional offsets

## [0.7.0](changelog/0.7.x/0.7.0.md) — 2026-08-13 · ⚠️ Breaking

Node.js consumers need Node.js 20.9.0 or later with the update to sharp 0.35, and the repository gains devcheck, check, and test:all scripts plus GitHub issue forms

## [0.6.1](changelog/0.6.x/0.6.1.md) — 2026-06-12

Fixes the gifenc import error under Node v26 ESM and redraws the 3x5 lowercase g so it is distinct from the digit 9

## [0.6.0](changelog/0.6.x/0.6.0.md) — 2026-06-11 · ⚠️ Breaking

Canvas stores RGBA with real transparency, client methods return a PixooResult to narrow on ok, resolveColor() throws on unknown colors, and PixooClient.discover() finds devices on the LAN

## [0.5.0](changelog/0.5.x/0.5.0.md) — 2026-06-11 · ⚠️ Breaking

SVG fills support holes and sampled Bézier curves, narrow glyphs lose their phantom left gaps, out-of-range hues normalize, and every DeviceConfig field is optional

## [0.4.0](changelog/0.4.x/0.4.0.md) — 2026-02-22

Animated GIF export with encodeAnimationGif() and saveAnimationGif()

## [0.3.2](changelog/0.3.x/0.3.2.md) — 2026-02-20

Social preview image for the GitHub repository, and README badges on a single row

## [0.3.1](changelog/0.3.x/0.3.1.md) — 2026-02-20

A visual test script for both bitmap fonts, and demo.ts rewritten to generate a README header image

## [0.3.0](changelog/0.3.x/0.3.0.md) — 2026-02-20

Lowercase a-z glyphs for the 3x5 font, and a Bun requirement of 1.3 or later

## [0.2.2](changelog/0.2.x/0.2.2.md) — 2026-02-20

npm package metadata, and separate README sections for installing the library and developing it locally

## [0.2.1](changelog/0.2.x/0.2.1.md) — 2026-02-20

License changed from MIT to Apache 2.0

## [0.2.0](changelog/0.2.x/0.2.0.md) — 2026-02-20 · ⚠️ Breaking

Support for Pixoo-16 and Pixoo-32 alongside Pixoo-64, with DISPLAY_SIZE renamed to DEFAULT_SIZE and a Canvas constructor that takes a size or a buffer

## [0.1.5](changelog/0.1.x/0.1.5.md) — 2026-02-20 · ⚠️ Breaking

Package renamed from @cyanheads/pixoo to @cyanheads/pixoo-toolkit

## [0.1.4](changelog/0.1.x/0.1.4.md) — 2026-02-19 · ⚠️ Breaking

Filled triangles with Canvas.fillTriangle(), client retries with exponential backoff, and parseHexString() returning null for invalid input

## [0.1.3](changelog/0.1.x/0.1.3.md) — 2026-02-19

Vitest suite of 192 tests covering all source modules

## [0.1.2](changelog/0.1.x/0.1.2.md) — 2026-02-19

Runtime and npm scripts moved from Node.js to Bun

## [0.1.1](changelog/0.1.x/0.1.1.md) — 2026-02-19 · ⚠️ Breaking

Animations reset the GIF ID so the device no longer ignores them, send() returns errors instead of throwing, and downsampleSprite() returns cols and rows instead of width and height

## [0.1.0](changelog/0.1.x/0.1.0.md) — 2026-02-18

Canvas drawing, bitmap fonts, animations, image loading, PNG previews, and SVG paths for the 64x64 Pixoo-64, with an HTTP client to push frames and control the device
