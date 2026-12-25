# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.12.0] — 2026-12-25

### Changed

- **image:** `downsampleSprite()` throws `RangeError` when `cols` or `rows` is not a positive integer.
- **image:** `renderSprite()` throws `RangeError`, before drawing anything, when `scale`, `x`, or `y` is not finite.
- **canvas:** `fillTriangle()` fills a whole pixel that an edge passes exactly through, which it could leave out, so the pixels of some triangles change.
- **svg-path:** `fillSubpaths()`, `fillPolygon()`, and `renderSvgPath()` fills give a pixel on a straight edge shared by two paths to exactly one of them, where both or neither could paint it, so the pixels of some fills change.
- **preview:** `encodeAnimationGif()` and `saveAnimationGif()` keep every color of a frame with at most `maxColors` colors, where close colors were merged even in a frame with 256 or fewer (a ramp of 256 dark colors came out as 4). A frame with more is reduced by the variance split `quantize()` uses, so GIF colors and bytes differ from 0.11.0.
- **deps:** `sharp` ^0.35.5 → ^0.35.6, `vitest` ^5.1.0 → ^5.1.2, `eslint` ^10.15.0 → ^10.17.0, `typescript-eslint` ^8.72.2 → ^8.77.0, `prettier` ^3.10.1 → ^3.10.3, and `@types/bun` ^1.4.4 → ^1.5.0.

### Fixed

- **image:** `loadAnimation()` returns every frame of an animated WebP with an EXIF orientation upright and in source order, where orientations 3 and 4 reversed the frames and 5–8 threw (#67).
- **image:** `renderSprite()` swaps the body and dark colors when `bodyColor` and `darkColor` are each other's originals, where it painted both the same.
- **image:** `renderSprite()` paints only the part of each cell that is on the canvas, so its running time no longer grows with the square of `scale`.
- **image:** `renderSprite()` leaves no gap inside a cell at a fractional `scale` or position, where rounding could skip a row or column (row 1 of a second-row cell at `scale` 1.4 and `y` −0.4).

## [0.11.0] — 2026-11-15

### Added

- **client:** `send()`, `resetGifId()`, `push()`, `pushAnimation()`, and `playGifUrl()` take `{ signal }` (the new `PixooCallOptions` type); once it aborts the call sends nothing further and rejects with the signal's reason instead of returning a `PixooResult`.
- **client:** `PixooErrorKind` gains `'response'` for a reply that is not the API's JSON envelope with a numeric `error_code`, which is returned without a retry.

### Changed

- **client:** `push()`, `pushAnimation()`, and `playGifUrl()` take turns, so a push made while another is sending waits for it and no two pushes interleave frames; each reads its canvases when called.
- **client:** `Channel` is a const object with a `0 | 1 | 2 | 3` union type of the same name where it was an enum, and `tsconfig.json` sets `erasableSyntaxOnly`.
- **client:** the constructor throws `RangeError` for a `size` other than 16, 32, or 64, a `timeout` that is not a positive number, `retries` that is not a non-negative integer, or a `retryDelay` or `minPushInterval` that is negative or not finite.
- **client:** a `'network'` failure message carries the underlying cause, such as `ECONNREFUSED`, after `fetch failed`.
- **canvas:** `fillCircle()` about an integer center fills the midpoint disc of the radius's ceiling clipped to the `dx² + dy² ≤ r² + r` footprint, so the pixels of some circles change, and the 1px `drawCircle()` ring is its edge for every integer center (#66).
- **svg-path:** `fillSubpaths()`, `fillPolygon()`, and `renderSvgPath()` fill the pixels whose centers lie inside the path on half-open spans, shifting fills by up to a pixel so that `M0 0H4V4H0Z` matches `fillRect(0, 0, 4, 4)`.
- **preview:** `encodeAnimationGif()` and `saveAnimationGif()` throw `RangeError` for a `speed` outside 0 to 655350 ms or a `maxColors` that is not an integer from 1 to 256.
- **animation:** `new Animation()` throws `RangeError` unless `frameCount` is a positive integer.
- **image:** `loadImage()`, `loadAnimation()`, and `downsampleSprite()` apply the EXIF orientation of a raster image.
- **deps:** `sharp` ^0.35.4 → ^0.35.5, `vitest` ^5.0.2 → ^5.1.0, `eslint` ^10.11.0 → ^10.15.0, `typescript-eslint` ^8.70.1 → ^8.72.2, `prettier` ^3.9.9 → ^3.10.1, `@types/bun` ^1.4.2 → ^1.4.4, and the lockfile's `brace-expansion` 5.0.9 → 5.0.13.

### Fixed

- **canvas:** `fillCircle()` at an integer radius about an integer center no longer leaves a fill pixel outside the `drawCircle()` ring of the same center and radius (#66).
- **canvas:** `fillTriangle()` draws the bottom row of a triangle whose flat bottom edge lies on a whole-pixel row, which it dropped.
- **canvas:** `blit()` of a canvas onto itself reads the pixels as they were before the call.
- **preview:** `encodeAnimationGif()` quantizes each frame at source resolution before upscaling, so the palette is no longer built from the enlarged copy.
- **client:** a reply that is not JSON, or has no numeric `error_code`, returns a `'response'` failure where it came back as a `'network'` or `'device'` failure.

## [0.10.0] — 2026-09-26

### Added

- **finish:** `downsample(canvas, width, height)` shrinks a canvas by exact area averaging in linear light, color weighted by alpha, so no output channel leaves the range of the source pixels it covers and hard edges don't ring (#45).
- **finish:** `quantize(canvas, options)` reduces a canvas to a palette built by variance split (`colors`, 2–256) or to a given `palette`, with `dither` set to `'none'`, `'bayer4'`, or `'floyd-steinberg'`; alpha passes through (#45).
- **finish:** `correctForPanel(canvas, response)` returns the frame to push so the panel shows the canvas under a measured `[drive, light]` `PanelResponse`, and `simulatePanel(canvas, response)` shows what the panel displays for a frame pushed as is (#45).
- **canvas:** `blit()` takes a `mode`: `'normal'` (source-over, the default), `'add'`, `'screen'`, or `'multiply'` (#46).
- **canvas:** `fillRect()`, `fillCircle()`, `fillTriangle()`, `drawRect()`, `drawLine()`, and `drawCircle()` take a trailing options object with `alpha` (0–1, composited source-over, each pixel once); the three strokes also take `width` in whole pixels, and `drawLine()` and `drawCircle()` take `antialias` (#46).
- **font:** `FONT_5x7` and `FONT_3x5` gain `° ← ↑ → ↓ ▲ ▼ ♥ · …` (#47).
- **font:** `parseBdf(text)` reads the text of a BDF font into a `BitmapFont`, placing each glyph by its `BBX` and `DWIDTH` through the new optional `metrics` map of `GlyphMetrics` (#47).
- **font:** `FONT_DIGITS_11x18` sets `0–9`, space, and `: . - + / % ° ?` as 11×18 numerals on one 13-pixel advance, so a clock keeps its width as the time changes (#47).
- **client:** `playGifUrl(url)` has the device download and loop a GIF from a URL (`Device/PlayTFGif`, `FileType` 2) and throws `RangeError` before any request for a URL over 255 bytes as UTF-8; `ok: true` means only that the device accepted the command (#50).
- **core:** `downsample`, `quantize`, `correctForPanel`, `simulatePanel`, `parseBdf`, `FONT_DIGITS_11x18`, and the types `Dither`, `QuantizeOptions`, `PanelResponse`, `GlyphMetrics`, `BlendMode`, `BlitOptions`, `FillOptions`, and `StrokeOptions` are exported from both the main entry and `/core` (#45, #46, #47).

### Changed

- **canvas:** `fillCircle()` fills the pixels with `dx² + dy² ≤ r² + r` at every radius, where it used `dx² + dy² ≤ r²`, so every filled circle's pixels change, an integer-radius disc loses the one-pixel nub at each axis end, and the fractional-radius `drawCircle()` ring follows (#63).
- **canvas:** a 1px `drawCircle()` keeps the midpoint ring only at an integer center and radius; any other center or radius draws the edge of the `fillCircle()` footprint about the exact center, so the outline stays on the disc (#58, #65).
- **client:** a `NaN` or infinite number passed to `setTimer()`, `setScoreboard()`, `setClock()`, `playBuzzer()`, `sendText()`, `setChannel()`, `clearText()`, or the `speed` of `push()` and `pushAnimation()` throws `RangeError` naming the method and parameter before any request, where JSON sent it as `null`; `setBrightness()` throws for `NaN` and still clamps `±Infinity` (#53, #60).
- **font:** `drawText()`, `measureText()`, and `drawTextCentered()` throw `RangeError` naming the function for a non-finite position, region, or `letterSpacing`, or a `scale` that is not a finite number of at least 1, where they returned `NaN` or drew nothing (#61).
- **font:** `drawText()` and `measureText()` read code points, so a character outside the Basic Multilingual Plane is one glyph or one `?`, and a font whose cell or any `metrics` entry is wider than 32 pixels throws `RangeError` (#47).
- **svg-path:** `fillSubpaths()`, `fillPolygon()`, and `strokeSubpaths()` check every point before drawing and throw `RangeError` naming themselves for a non-finite coordinate, where the error named the canvas method they delegate to and `strokeSubpaths()` had already drawn the segments before the bad point (#62).
- **svg-path:** `renderSvgPath()` throws `RangeError` naming itself for a non-finite `svgViewBox` or `targetRect` entry or path coordinate, before anything is drawn (#64).
- **scripts:** `font-test.ts` alternates two frames, the second showing the glyphs past ASCII and `FONT_DIGITS_11x18` (#47).
- **deps:** `vitest` ^4.1.10 → ^5.0.2, so running the test suite needs Node.js ≥ 22.12; consumers are unaffected.
- **deps:** `sharp` ^0.35.3 → ^0.35.4, `typescript-eslint` ^8.67.0 → ^8.70.1, `eslint` ^10.8.1 → ^10.11.0, `prettier` ^3.9.6 → ^3.9.9, `@types/bun` ^1.3.14 → ^1.4.2.

### Fixed

- **canvas:** `blit()` floors fractional offsets before compositing, so a fractional offset no longer spreads a pixel's RGBA bytes across two pixels, and a non-finite offset throws `RangeError` instead of drawing nothing (#54).
- **canvas:** `drawRect()` draws nothing when the region `fillRect()` fills for the same arguments is empty, instead of two stray lines for a zero or negative width or height (#55).
- **canvas:** `setPixel()` and `blendPixel()` throw `RangeError` naming the method for a `NaN` alpha, where `blendPixel()` erased the destination pixel and `setPixel()` stored an invisible one (#56).
- **canvas:** `drawCircle()` costs at most the canvas area however large the radius, where it walked the whole circumference — `drawCircle(32, 32, 1e15, c)` returns at once (#57).
- **canvas:** `drawTriangle()` checks all six vertex coordinates before drawing, so a non-finite one throws `RangeError` naming `drawTriangle` with no edge drawn, instead of an error naming `drawLine` (#59).

## [0.9.0] — 2026-09-26

### Added

- **canvas:** `new Canvas(width, height)` and `new Canvas(size)` take any integer dimensions from 1 to 4096, throwing `RangeError` for anything else, and `Canvas.fromRgba(rgba, width, height)` copies straight-alpha RGBA bytes of any valid size (#44).
- **image:** `loadAnimation()` decodes every frame of an animated GIF or WebP to a `LoadedAnimation` (`frames`, `delays`, `sourceFrames`), each frame placed as `loadImage()` places a still; `maxFrames` samples a longer source evenly and sums the delays each kept frame stands in for (#48).
- **image:** `loadImage()` and `downsampleSprite()` accept encoded image bytes — a `Buffer` or any `Uint8Array` — in place of a file path (#43).
- **core:** new `@cyanheads/pixoo-toolkit/core` entry exports the canvas, color, font, svg-path, and animation modules with no Node built-in or package in their import graph, so a bundler can target the browser; the main entry re-exports it, so both share one `Canvas` (#49).
- **index:** barrel now exports `loadAnimation` and `type LoadedAnimation` (#48).

### Changed

- **canvas:** `new Canvas(buffer)` with a length that matches no panel size throws `RangeError` instead of `Error`, and the message points to `Canvas.fromRgba` for other dimensions (#44).
- **canvas:** `toBase64()` encodes with the web-standard `btoa` instead of the Node `Buffer` global, so it runs in a browser (#49).
- **preview:** `savePng()`, `saveAnimationPngs()`, `encodeAnimationGif()`, and `saveAnimationGif()` default `scale` to the largest integer from 1 to 8 that keeps the output within 4096 px per side, so the default drops below 8 for canvases over 512 px per side (#44).
- **image:** `renderSprite()`'s default `scale` is `floor(min(width / cols, height / rows))`, fitting the grid inside a non-square canvas (#44).

### Fixed

- **image:** `loadImage()` now resizes from the full-resolution decode for every format, so the default `nearest` kernel returns only source colors on WebP and JPEG downscales instead of pixels sharp's shrink-on-load had already blended (#52).
- **color:** `resolveColor()` throws and `tryResolveColor()` returns `null` for `Object.prototype` names such as `constructor` and `__proto__`, in any case, instead of returning the prototype member (#51).
- **preview:** `encodeAnimationGif()` and `saveAnimationGif()` throw `RangeError` when the scaled frame exceeds 65535 px on either side, instead of writing a GIF whose 16-bit dimensions overflow (#44).
- **packaging:** the package ships `src/` beside `dist/src`, so every published `.js.map` and `.d.ts.map` resolves and go-to-definition reaches the TypeScript source (#42).

## [0.8.2] — 2026-08-13

### Fixed

- **image:** `renderSprite()` now throws `RangeError` naming the row and lengths when a sprite grid's rows disagree in width, instead of reading past a short row or silently dropping a long row's trailing cells (#41).
- **scripts:** `PIXOO_IP` and `PIXOO_SIZE` now resolve through a shared `deviceFromEnv()` (`scripts/env.ts`), so every script sizes its client and canvas from the documented env var instead of a fixed 64-pixel default (#40).

## [0.8.1] — 2026-08-13

### Changed

- **tsconfig:** `noUncheckedIndexedAccess` enabled; the 11 `scripts/` sites it flagged were `NAMED_COLORS` index-signature lookups, moved onto `Color.*` constants or the string-color path. Emitted `.d.ts` files are byte-identical — no public API or runtime change (#36).

## [0.8.0] — 2026-08-13

### Added

- **svg-path:** `strokeSubpaths()` draws a subpath's point ring as 1-pixel segments, `i` to `i + 1` only — no implicit closing edge on an open ring (#34).
- **svg-path:** `renderSvgPath()` takes a `RenderSvgPathOptions` argument selecting `mode: 'stroke'` for outline paths (`fill="none"`); `mode: 'fill'` (default) is unchanged (#34).
- **index:** barrel now exports `strokeSubpaths`, `type RenderSvgPathOptions`, and `type PngOptions` (#34, #39).

## [0.7.12] — 2026-08-13

### Added

- **client:** `minPushInterval` option spaces `Draw/SendHttpGif` sends in `push()` and `pushAnimation()`, off by default; `Draw/ResetHttpGifId` and non-draw commands go unthrottled (#35).

### Fixed

- **client:** `push()` and `pushAnimation()` now throw `RangeError` when a canvas doesn't match the client's configured `size`, instead of sending a `PicWidth` the device can't render (#31).

## [0.7.11] — 2026-08-13

### Added

- **preview:** `canvasToPng()` and `savePng()` take an opt-in `{ alpha: true }` option that encodes PNG color type 6 (RGBA) straight from the canvas buffer, preserving transparency; the default output is unchanged — alpha still flattens over black (#33).

### Fixed

- **preview:** `canvasToPng()`, `savePng()`, `encodeAnimationGif()`, and `saveAnimationGif()` now throw `RangeError` when `scale` is not a positive integer, instead of writing a corrupt PNG/GIF for `0`, `NaN`, a negative factor, or a fraction (#32).

## [0.7.10] — 2026-08-13

### Fixed

- **font:** `GLYPHS_3x5` now defines a `?` glyph, so `resolveGlyph()`'s missing-character fallback renders the marker instead of silently dropping unsupported characters while still consuming their cell width (#29).
- **font:** `GLYPHS_3x5` now covers the same printable-ASCII range as `GLYPHS_5x7` — adds `` " # $ % & ' * ; < = > ? @ [ \ ] ^ _ ` { | } ~ `` (#30).
- **font:** `GLYPHS_3x5`'s `p` now renders with a lowercase form (body below the cap line, descending stem) instead of sharing `P`'s bitmap (#38).

## [0.7.9] — 2026-08-13

### Fixed

- **canvas:** `fillTriangle()` no longer leaves a one-pixel gap at a fractional middle-vertex y — the upper scanline half now ends at `Math.ceil(by) - 1` (#25).
- **canvas:** `fillRect()`, `fillCircle()`, `drawRect()`, `drawLineH()`, `drawLineV()`, and `gradientRadial()` now throw `RangeError` on non-finite coordinates, dimensions, or radii instead of silently no-opping; `drawCircle()` also validates the center, not just the radius (#26).
- **canvas:** `scroll()` throws `RangeError` on a non-finite offset instead of erasing the canvas (#27).
- **canvas:** `gradientRadial()` resolves its center pixel to the inner color at `radius = 0` instead of interpolating with a `0 / 0` factor (#28).
- **color:** `lerpColor()` and `dimColor()` treat a `NaN` factor as `0` instead of propagating `NaN` channels; `dimColor()` also saturates every channel — including a zero one — for an infinite factor instead of returning `NaN` on `0 * Infinity` (#28).

## [0.7.8] — 2026-08-13

### Added

- Agent Skills (`skills/`) for `git-wrapup`, `release-and-publish`, and `report-issue-local`; `bun run list-skills` prints their index with absolute paths.
- `.github` community health files: `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `SECURITY.md`, `FUNDING.yml`.
- `engines` field in `package.json` pinning Node `>=20.9.0` and Bun `>=1.3.0`, matching the floor `README.md` already documented.

### Changed

- **canvas:** `getPixel()` now derives from `getPixelRgba()` instead of duplicating bounds/index logic.
- **color:** `tryResolveColor()` branches on `typeof` instead of `Array.isArray` plus a cast.
- **font:** dropped the `G()` identity-wrapper around glyph bitmask arrays; imports moved to the top of the file.
- **image:** `downsampleSprite()` and `renderSprite()` factor shared `isDark`/`sameRgb` helpers out of duplicated per-channel comparisons.
- **svg-path:** `fillSubpaths()` fills scanline spans with `Canvas.drawLineH()` instead of a per-pixel `setPixel` loop.

## [0.7.7] — 2026-08-13

### Fixed

- **svg-path:** `A` and `a` commands now rasterize SVG elliptical arcs with radius correction, rotation, sweep selection, compact flag parsing, and scale-aware sampling instead of collapsing to endpoint chords (#21).

## [0.7.6] — 2026-08-13

### Fixed

- **color:** `parseHexString()`, `tryResolveColor()`, and `resolveColor()` now reject malformed hexadecimal strings instead of accepting partially valid pairs (#16).

## [0.7.5] — 2026-08-13

### Fixed

- **image:** `downsampleSprite()` now clamps quantized body-color channels to valid RGB bytes, so saturated image colors return 255 rather than 260 (#15).

## [0.7.4] — 2026-08-13

### Fixed

- **animation:** `pushAnimation()`, `encodeAnimationGif()`, and `saveAnimationGif()` now reject mixed-size frame sequences with `RangeError` before device requests, GIF encoding, or file writes (#18).

## [0.7.3] — 2026-08-13

### Fixed

- **client:** `send(command, params)` now keeps the explicit command authoritative when `params` also contains a top-level `Command`, while preserving all other parameters (#19).
- **client:** HTTP retries now apply only to 408, 429, 500, 502, 503, and 504; other HTTP failures return immediately without repeating the command (#20).

## [0.7.2] — 2026-08-13

### Fixed

- **canvas:** `drawCircle()` now rejects `NaN` and infinite radii with `RangeError` before rasterization, preventing non-finite values from hanging the midpoint-circle loop (#23).

## [0.7.1] — 2026-08-13

### Fixed

- **canvas:** `scroll()` now floors finite offsets before copying RGBA pixels, preventing fractional offsets from splitting channel bytes across pixels (#14).
- **canvas:** `drawLine()` rejects `NaN` and infinite endpoints with `RangeError` before mutating the canvas or entering Bresenham rasterization (#17).
- **canvas:** `drawLine()` bounds finite off-canvas traversal, so extreme segments render their visible pixels or return without mutation instead of hanging (#24).
- npm repository metadata now uses the canonical `git+https` URL, avoiding publish-time normalization warnings.

## [0.7.0] — 2026-08-13

### Added

- GitHub issue forms for bug reports and feature requests, including device, runtime, subsystem, and reproduction context.
- `clean`, `rebuild`, `typecheck`, `docs:check`, `devcheck`, `check`, and `test:all` scripts; `prepublishOnly` now runs the documentation, static-analysis, clean-build, and test gates.

### Changed

- **Breaking:** `sharp` ^0.34.5 → ^0.35.3; Node.js consumers now require Node.js >= 20.9.0.
- `@types/bun` ^1.3.9 → ^1.3.14.
- `eslint` ^10.0.0 → ^10.8.1.
- `prettier` ^3.8.1 → ^3.9.6.
- `typescript` ^5.9.3 → ^6.0.3.
- `typescript-eslint` ^8.56.0 → ^8.67.0.
- `vitest` ^4.0.18 → ^4.1.10.

### Fixed

- `scripts/demo.ts` now bounds glow rendering by the target canvas dimensions rather than 64×64.
- Animated GIF tests now validate frame dimensions and the GIF trailer.

## [0.6.1] — 2026-06-12

### Fixed

- **preview**: `gifenc` import rewritten as a namespace import with runtime default-unwrap — fixes `SyntaxError: The requested module 'gifenc' does not provide an export named 'GIFEncoder'` under Node v26 ESM. The CJS build's named-export lexer fails in strict ESM; the new pattern handles Node CJS interop (`gifencNs.default` is the module object) and Bun/bundler ESM paths (`gifencNs` has named exports directly) without branching on runtime.
- **font**: `FONT_3x5` lowercase `'g'` glyph redrawn — row 2 changed from `011` to `101` (open bowl instead of closed bar), making `'g'` visually distinct from digit `'9'` in the 3×5 grid.

## [0.6.0] — 2026-06-11

### Added

- **`tryResolveColor(c)`** — returns `RGB | null` for callers that need to probe without throwing (#8).
- **`Canvas.getPixelRgba(x, y)`** — returns the stored `[r, g, b, a]` tuple; `getPixel` continues to return RGB only (#11).
- **`Canvas.toRgbBuffer()`** — flattens the RGBA working buffer to a `width × height × 3` RGB array, compositing alpha over black. This is the device wire layout (#11).
- **`Canvas.setPixel(x, y, color, alpha?)`** — optional `alpha` parameter (default 255) stores the alpha byte directly (#11).
- **`PixooResult<T>`** discriminated union — `{ ok: true; data }` or `{ ok: false; kind; message; status?; deviceCode? }`. Narrowing on `ok` is the only way to reach response data, so TypeScript forces error inspection (#9).
- **`PixooFailure`** and **`PixooErrorKind`** (`'network' | 'timeout' | 'http' | 'device'`) — exported from the barrel; separates retryable transport failures from device rejections (#9).
- **`unwrap(result)`** — throws `[kind] message` on failure; convenience for scripts that prefer exceptions over narrowing (#9).
- **`DiscoveredDevice`** — `{ name, id, ip }` type for results from `PixooClient.discover()` (#12).
- **`PixooClient.discover(timeoutMs?)`** — static method that calls Divoom's cloud discovery endpoint and returns typed `DiscoveredDevice[]` for Pixoo devices on the caller's LAN (#12).

### Changed

- **Breaking:** **`resolveColor`** throws an `Error` on unresolvable strings instead of returning white; tuple/number components are clamped to 0–255 integers (#8).
- **Breaking:** **`Canvas`** internal buffer is now RGBA (`width × height × 4`). A fresh canvas is fully transparent (alpha 0); drawing primitives write alpha 255. `Canvas.buffer` is the raw RGBA data — use `toRgbBuffer()` or `toBase64()` for device wire format (#11).
- **Breaking:** **`Canvas.blit`** uses source-over alpha compositing — undrawn (alpha 0) source pixels are skipped; drawn true-black pixels land correctly. `transparentColor` option deprecated; real transparency comes from source alpha (#11).
- **Breaking:** **`Canvas.blendPixel`** is now a proper source-over composite — destination alpha participates; compositing onto a transparent pixel stores the color at the given opacity (#11).
- **Breaking:** **`Canvas.clear()`** with no argument erases to fully transparent (was fill black); `clear(color)` fills opaque as before (#11).
- **Breaking:** All `PixooClient` methods return `PixooResult` instead of the removed `PixooResponse` type. Device rejections (non-zero `error_code`) are returned immediately without retry (#9).
- **Breaking:** **`pushAnimation`** throws `RangeError` for empty frames instead of returning a `PixooResult` error (#9).
- **`Canvas` constructor** accepts RGBA buffers (`width × height × 4`) in addition to RGB buffers (`width × height × 3`, upconverted to fully opaque RGBA) (#11).
- **`Canvas.scroll`** vacated pixels become transparent instead of black (#11).
- **`loadImage`** composites source pixels via `blendPixel` — source alpha is preserved; semi-transparent edges blend instead of hard-thresholding at 128 (#11).
- **`toBase64()`** and the PNG/GIF encoders in `preview.ts` call `toRgbBuffer()` to flatten alpha at the export edge (#11).

### Removed

- **`Color.TRANSPARENT`** — was a sentinel alias for `[0, 0, 0]` (not real alpha). Canvas now has native transparency (#8 #11).
- **`PixooResponse`** — replaced by `PixooResult<T>` (#9).

## [0.5.0] — 2026-06-11

### Added

- `parseSvgPathSubpaths()` — parses a path `d` string into one ring per M/z boundary; exported from the barrel (#3).
- `fillSubpaths()` — even-odd scanline fill across multiple rings; produces holes for donut shapes and letter counters; exported from the barrel (#3).
- `prepublishOnly` script in package.json — runs `bun run build` automatically before `npm publish`.

### Fixed

- **font**: `glyphMetrics()` tracks both leftmost and rightmost ink columns; `drawText` renders each glyph shifted so its leftmost ink lands at the pen position — eliminates phantom left-side gaps on narrow/centered glyphs (`!`, `.`, `:`, `'`, `(`, `i`) (#2).
- **svg-path**: `renderSvgPath`/`fillSubpaths` split paths at M/z boundaries and use modulo-edge implicit ring closure — unclosed paths fill identically to their Z-terminated equivalents; multi-subpath paths produce correct even-odd holes instead of a phantom connector edge (#3).
- **svg-path**: `tokenize` uses a `NUMBER_RE` regex lexer instead of string-split — handles compact decimals (`.5.5`, `5-3`) and exponents without producing NaN coordinates (#4).
- **svg-path**: C/S/Q/T Bézier commands are now sampled at `CURVE_SAMPLES=12` points instead of collapsing to their endpoint; S/T carry the reflected control-point state across segments (#10).
- **color**: `hslToRgb` normalizes hue with `((h % 360) + 360) % 360` before the sector branches — out-of-range hues from animated sweeps no longer produce wrong channels or negative RGB components that wrap mod 256 (#5).
- **client**: `push()` and `pushAnimation()` check the `Draw/ResetHttpGifId` response; `error_code !== 0` causes an immediate return without sending any frames (#6).
- **client**: `DeviceConfig` fields are now all optional — the `Channel/GetAllConf` response set varies by firmware; JSDoc notes `getChannel()` as the reliable channel source (#7).

### Changed

- **animation**: `Animation` constructor no longer emits a `console.warn` for `frameCount > 40`; the limit is now documented in the JSDoc instead.

### Removed

- `package-lock.json` removed from version control — `bun.lock` is the canonical lockfile; `package-lock.json` added to `.gitignore`.

## [0.4.0] — 2026-02-22

### Added

- Animated GIF encoding and export via `encodeAnimationGif()` (returns `Uint8Array`) and `saveAnimationGif()` (writes to disk).
- `gifenc` dependency (`^1.0.3`) for GIF palette quantization and frame encoding.
- `src/gifenc.d.ts` type declarations for gifenc (no shipped types).

## [0.3.2] — 2026-02-20

### Added

- `assets/social_preview_header.png` — social preview image for GitHub repository.

### Changed

- README badges consolidated to a single inline row.

## [0.3.1] — 2026-02-20

### Added

- `scripts/font-test.ts` — visual test for both bitmap fonts (FONT_5x7 and FONT_3x5) with mixed-case rendering.
- `assets/readme_header.png` — pixel-art header image for README.
- `assets/hello_from_claude.png` — screenshot of hello-claude script output.
- README header image displayed at top of README.

### Changed

- `scripts/demo.ts` rewritten as README header generator — renders a space-themed 64×64 canvas with glowing orbs, rainbow gradient bar, geometric accents, and toolkit title text.

## [0.3.0] — 2026-02-20

### Added

- Lowercase a-z glyphs for `FONT_3x5` — distinct ascender/descender/body forms within the 3×5 grid.
- Tests for lowercase glyph existence and distinct rendering in `FONT_3x5`.
- Test for auto-uppercase fallback when a font lacks a specific glyph.

### Changed

- README module descriptions expanded with full feature lists (Canvas, Device Client).
- README Device API section now includes import example.
- Bun version requirement updated to >= 1.3.

## [0.2.2] — 2026-02-20

### Added

- npm metadata: `author`, `repository`, `homepage`, `bugs`, and `keywords` fields in package.json.
- Install section in README for library consumers (`npm install` / `bun add`).

### Changed

- README "Installation" section split into "Install" (for consumers) and "Local Development" (for contributors).

## [0.2.1] — 2026-02-20

### Changed

- License changed from MIT to Apache 2.0 for consistency with other cyanheads projects.
- Added `license` field to package.json.

## [0.2.0] — 2026-02-20

### Added

- Multi-size display support: `Canvas`, `PixooClient`, `Animation`, `loadImage`, and `renderSvgPath` now support Pixoo-16 (16×16), Pixoo-32 (32×32), and Pixoo-64 (64×64).
- `PixooSize` type (`16 | 32 | 64`) exported from barrel.
- `PixooClientOptions.size` option to configure display size per client instance.
- `Canvas` constructor accepts a `PixooSize` number or a `Uint8Array` buffer (size inferred from length).
- `.env.example` with `PIXOO_IP` and `PIXOO_SIZE` configuration.
- Tests for multi-size canvas construction, cross-size blit, gradient, clone, and bounds checking.
- `publishConfig.access: "public"` in package.json for scoped npm publishing.

### Changed

- **Breaking:** `DISPLAY_SIZE` constant renamed to `DEFAULT_SIZE`.
- **Breaking:** `Canvas` constructor signature changed from `(source?: Uint8Array)` to `(sizeOrSource?: PixooSize | Uint8Array)`.
- All drawing primitives use instance `width`/`height` instead of hardcoded 64.
- `PixooClient.push()` and `pushAnimation()` send `PicWidth` from canvas dimensions instead of hardcoded 64.
- `PixooClient.sendText()` defaults `TextWidth` to `this.size` instead of 64.
- `Animation` constructor accepts optional `size` parameter, propagated to frame canvases.
- `buildAnimation()` accepts optional `size` parameter.
- `loadImage()` accepts optional `size` parameter for new canvas creation.
- `renderSvgPath()` `targetRect` defaults to canvas dimensions instead of hardcoded `[0, 0, 64, 64]`.
- `renderSprite()` scale/offset calculations use `canvas.width` instead of `DISPLAY_SIZE`.
- `.env` added to `.gitignore`.

## [0.1.5] — 2026-02-20

### Changed

- Renamed package from `@cyanheads/pixoo` to `@cyanheads/pixoo-toolkit`.
- Moved test files from `src/` to dedicated `tests/` directory.
- Updated vitest, eslint, and tsconfig to reference `tests/` instead of colocated `src/*.test.ts`.
- Updated lint/format scripts to include `tests/` directory.

## [0.1.4] — 2026-02-19

### Added

- ESLint (v10, flat config with typescript-eslint strict) and Prettier (v3.8) tooling.
- `lint`, `format`, and `format:check` npm scripts.
- `Canvas.fillTriangle()` — scanline rasterization for filled triangles.
- `PixooClient` retry support — `retries` and `retryDelay` options with exponential backoff on transient failures.
- `resolveGlyph()` helper in font module — auto-uppercases characters when a font lacks lowercase glyphs (e.g. FONT_3x5).
- Tests for `fillTriangle`, `parseHexString` null validation, `resolveColor` fallback, client retry logic, and font auto-uppercase.

### Changed

- `parseHexString()` now returns `RGB | null` instead of silently coercing invalid input to zeros.
- `resolveColor()` returns white `[255, 255, 255]` for unresolvable color strings.
- `NAMED_COLORS` typed as `Readonly<Record<string, RGB>>`.
- `Canvas.clear()` optimized — uses `buffer.fill(0)` for black.
- `Canvas.blit()` optimized — direct buffer access with pre-clamped bounds instead of per-pixel `inBounds` checks.
- `saveAnimationPngs()` parallelized with `Promise.all`.
- Cached `TextEncoder` instance in preview module.
- `let` → `const` fix in `Canvas.drawLine()`.
- Applied Prettier formatting across all source, test, and script files.
- Removed `@types/sharp` devDependency (types bundled with sharp 0.34).

## [0.1.3] — 2026-02-19

### Added

- Vitest test suite with 192 tests across 8 colocated test files covering all source modules.
- `vitest.config.ts` configuration.
- `test` and `test:watch` npm scripts.

### Changed

- Excluded `*.test.ts` files from TypeScript build output in `tsconfig.json`.

## [0.1.2] — 2026-02-19

### Changed

- Migrated runtime from Node.js to Bun.
- Replaced `@types/node` with `@types/bun` in devDependencies.
- Removed `engines` field from package.json (Bun manages its own version).
- Updated all npm scripts to use `bun run` / `bun` instead of `npx` / `node`.
- Updated CLAUDE.md: runtime references, script run commands, added Scripts table and Maintenance section.
- Updated README.md: badge, prerequisites, install/build/run commands reflect Bun.

### Added

- `bun.lock` lockfile.

## [0.1.1] — 2026-02-19

### Fixed

- `PixooClient.pushAnimation()` now calls `resetGifId()` before sending frames, matching the behavior of `push()`. Previously, animations could be silently ignored by the device.
- `PixooClient.buzzer()` sent incorrect command name (`Device/PlayTFGif` → `Device/PlayBuzzer`).
- `PixooClient.send()` now returns a structured error on non-OK HTTP responses instead of throwing.
- `PixooClient.send()` now catches network/timeout errors gracefully instead of throwing unhandled exceptions.
- `PixooClient.pushAnimation()` returns an error immediately when given an empty frames array.
- `PixooClient.pushAnimation()` resets GIF ID on mid-animation errors for cleaner recovery.
- `PixooClient.picId` wraps at 10000 to prevent overflow after sustained use.
- `parseHexString` and `resolveColor` now guard against `NaN` from invalid hex input.
- `NAMED_COLORS.claude` corrected from `[230, 150, 60]` to `[230, 150, 70]`.
- `FONT_3x5` glyph for `V` was identical to `U`; corrected to taper at row 4.
- `measureText` / `drawText` now fall back to the `?` glyph for unknown characters instead of using nominal width.
- `Canvas.drawLine()` now floors input coordinates for correct Bresenham rendering.
- `dimColor()` output clamped to [0, 255] to prevent invalid RGB values.
- SVG path tokenizer no longer incorrectly splits negative signs after scientific notation exponents (e.g. `1e-5`).
- `renderSvgPath` guards against zero-dimension viewBox.
- SVG path `Z`/`z` closePath now returns to the subpath start instead of always the first point.
- `Canvas` constructor validates buffer size, throwing on mismatched input.
- Fixed `package.json` export paths (`dist/index.js` → `dist/src/index.js`).

### Changed

- Bumped `typescript` from `^5.7.0` to `^5.9.3`.
- Bumped `@types/sharp` from `^0.31.1` to `^0.32.0`.
- `PixooClient.sendText()` `color` option now accepts `ColorLike` (RGB tuple, hex number, named string) instead of only hex strings.
- `DeviceConfig` type now includes `SelectIndex`.
- `Canvas.blit()` accepts an optional `transparentColor` parameter (default: black); pass `null` to copy all pixels.
- `Animation` constructor validates `frameCount` (must be positive) and warns when exceeding 40 frames.
- `downsampleSprite` return type renamed `width`/`height` to `cols`/`rows` for clarity.
- `downsampleSprite` returns an empty grid instead of crashing when the source image has no visible pixels.
- Extracted shared `glyphWidth` helper in font module.
- All scripts read device IP from `PIXOO_IP` environment variable with fallback to `<device-ip>`.
- Scripts use `NAMED_COLORS.claude` instead of hardcoded color tuples.
- Scripts import from barrel export instead of direct internal paths.
- Removed unused `run` script from package.json.
- Added `files` field to package.json for npm publishing.

### Added

- `LICENSE` file (later changed to Apache 2.0).
- SVG path parser supports Q/q, S/s, T/t, A/a commands (quadratic bézier, smooth cubic/quadratic, arc).
- Barrel export (`src/index.ts`) now includes `parseSvgPath`, `fillPolygon`, `renderSvgPath`, and `Point` type.
- `scripts/color-test.ts`: Color calibration chart — 4×4 grid of 16 numbered swatches with auto-contrast labels for verifying LED color accuracy.
- `scripts/hello-claude-animated.ts`: Animated "Hello from Claude" display — 20-frame sequence with sprite bouncing, leaning, and winking.
- `.gitignore`: Added `.DS_Store` exclusion.

### Removed

- Deleted `bun.lock` lockfile (use npm instead).

## [0.1.0] — 2026-02-18

### Added

- **Canvas** (`src/canvas.ts`): 64×64 RGB pixel buffer with drawing primitives — `setPixel`, `fillRect`, `fillCircle`, `drawRect`, `drawCircle`, `drawLine`, `drawTriangle`, `blendPixel`, `blit`, `scroll`, vertical/horizontal/radial gradients, and `toBase64` encoding for device payloads.
- **Color** (`src/color.ts`): `RGB`, `HSL`, and `ColorLike` types with full conversion utilities — `hslToRgb`, `rgbToHsl`, `rgbToHex`, `hexToRgb`, `parseHexString`, `resolveColor`, `lerpColor`, `dimColor`. Includes 30+ named color constants and a `Color` convenience object.
- **Font** (`src/font.ts`): Two bitmap fonts — `FONT_5x7` (full printable ASCII 32–126) and `FONT_3x5` (digits, uppercase, basic punctuation). Text rendering via `drawText`, `drawTextCentered`, and `measureText` with configurable letter spacing and pixel scaling.
- **Client** (`src/client.ts`): `PixooClient` HTTP client for Divoom Pixoo-64 devices — `push` (single frame), `pushAnimation` (multi-frame), channel/brightness/screen control, text overlays, scoreboard, timer, stopwatch, noise meter, buzzer, and raw `send`/`batch` command support. Uses native `fetch` with `AbortController` timeouts.
- **Animation** (`src/animation.ts`): `Animation` class and `buildAnimation` helper for constructing multi-frame sequences with per-frame render callbacks.
- **Image** (`src/image.ts`): `loadImage` for resizing any image to canvas via sharp (nearest-neighbor default), `downsampleSprite` for analyzing images into color-classified grids, and `renderSprite` for rendering grids with color overrides.
- **Preview** (`src/preview.ts`): Zero-dependency PNG encoder using only `node:zlib` — `canvasToPng`, `savePng`, and `saveAnimationPngs` with nearest-neighbor upscaling.
- **SVG Path** (`src/svg-path.ts`): SVG path `d` attribute parser supporting M/m, L/l, H/h, V/v, C/c, Z/z commands, scanline polygon fill via `fillPolygon`, and `renderSvgPath` with viewBox-to-canvas coordinate mapping.
- **Scripts**: `hello-claude.ts` (sprite + text demo) and `demo.ts` (static frame, starfield, shapes, animation with orbiting dot trail).
- **Assets**: `clawd.png` sprite source image.
- Project configuration: TypeScript strict mode, ESM, Node 20+, sharp dependency.
