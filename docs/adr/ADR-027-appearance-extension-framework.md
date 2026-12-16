---
id: ADR-027
title: Appearance Extension Framework (WP-19.3a)
status: accepted
date: 2026-12-13
updated: 2026-12-13
supersedes: null
area: public-appearance
rules:
  - id: R-027-1
    text: "Optional appearance packs live in data/appearance/<name>/, validate against docs/design/contract/appearance-manifest.schema.json at upload and serve time, and keep the default 'none' pack at 0 bytes and 0 requests."
    enforced_by: apps/api/src/conformance/wp19-3a-appearance-spec.conformance.test.ts
  - id: R-027-2
    text: "Zero unsafe-eval or new Function anywhere: contract v1 ships data-only (shader + allow-listed ornaments), and contract v2 executes timeline-strand inside a dedicated Web Worker with OffscreenCanvas and CSP default-src 'none' behind an explicit owner toggle."
    enforced_by: apps/api/src/conformance/wp19-3a-appearance-spec.conformance.test.ts
---

# ADR-027: Appearance Extension Framework (WP-19.3a)

- **Status:** Accepted (Spec Only — Runtime implemented in WP-19.3b)
- **Date:** 2026-12-13
- **Work Package:** WP-19.3a (V138, K178)
- **Contract Source of Truth:** `docs/design/contract/extension-slots.json`
- **Generated Schema:** `docs/design/contract/appearance-manifest.schema.json`

## Context

The platform default public surface ships with **zero motion** and **plain shapes**. Decorative shaders, timeline strands, and ornaments (inspired by the Spacetime reference architecture) must be optional, replaceable "appearance packs" stored in the owner's runtime `data/` directory rather than compiled into the core application bundle.

## Decision

### 1. Slot Registry (`pack` vs `platform`)

The complete slot registry is defined in `docs/design/contract/extension-slots.json` (generated docs in `docs/design/extension-slots.md`):

- **Customizable (`owner: "pack"`):**
  - `background-scene` (v1): GLSL fragment shader (`<= 50 KB`), rendered behind the public shell.
  - `timeline-strand` (v2): Canvas strand painter (`<= 20 KB`), executed in an isolated Worker + OffscreenCanvas.
  - `asof-mark` (v1): Ornament CSS token overrides from the strict property allow-list.
  - `choice-trace` (v1): Ornament CSS token overrides from the strict property allow-list.
- **Fixed by the platform (`owner: "platform"`):**
  - `layout-and-sheets`, `panel-toggles-and-geometry`, `timeline-titles-and-interaction`, `time-banner`, `core-components`, `header-footer-typography`, `travel-date-and-blur`, `nothing-after-chosen-month`, `animation-run-policy`, `wcag-contrast-and-pause`.

Every pack slot fails independently back to its platform default without breaking navigation, reading, or Ask.

### 2. Storage & Packaging

- Active/installed packs live under `data/appearance/<name>/` (outside the read-only application image, complying with the WP-19.1f runtime storage contract).
- Active pack ID and clamped parameter overrides are persisted in runtime settings (backed up alongside the DB).
- Default pack is `none`: **0 bytes** loaded, **0 extra HTTP requests**.
- Reference examples live in `examples/appearance/` (`time-warp`, `editorial-grain`, `starter-template`) outside the runtime bundle. Standalone `.html` preview files are never shipped.

### 3. Configuration Mechanism

- **Admin UI:** `Settings > Appearance > "Motion and decoration"`:
  - Pack selector (`None` default, plus installed packs).
  - Clamped parameter sliders generated from `manifest.params`.
  - Live preview panel surfacing the WebGL shader compile log on error.
  - Upload pack as `.zip` (validated against schema, size caps, path traversal, and WCAG contrast before persisting) and Remove action.
  - Explicit owner toggle `"This pack runs code"` required to enable v2 `timeline-strand` workers.
- **Headless:** Seed file under `data/appearance/` + runtime settings seed.

### 4. Constraints & Validation

- Manifest validated against `docs/design/contract/appearance-manifest.schema.json` at **both upload time and serve time**.
- Hard size caps: manifest `<= 8 KB`, shader `<= 50 KB`, strand `<= 20 KB`, total pack `<= 256 KB`.
- `resolution <= 0.5`; `overlay` (`page`, `travelling`, `side`) clamped to `30..100`.
- Ornament properties restricted to `ornamentAllowedProperties`; `url(`, `@import`, `expression(`, `javascript:`, and `data:` are rejected.
- Contract version `N` and `N-1` supported (`[1, 2]`).

### 5. Security & Threat Model

- **Dedicated Asset Route:** Only files explicitly referenced by `appearance.json` of the active pack are served via a dedicated route with fixed MIME types (`text/plain; charset=utf-8` for `.frag`, `application/javascript; charset=utf-8` for `strand.js`), `X-Content-Type-Options: nosniff`, and content-hash `ETag`. The `data/` directory is never exposed directly; path traversal (`../`, absolute paths, symlinks escaping pack root) is rejected.
- **No `unsafe-eval` anywhere:** The reference README's `new Function(...)` execution model is **rejected** because it requires `unsafe-eval` and gives `strand.js` full DOM/cookie access.
- **Two-tier execution model:**
  - **Contract v1 (data-only):** Fragment shader + ornament properties only. Zero script execution.
  - **Contract v2 (sandboxed strand):** `strand.js` runs inside a dedicated Web Worker with `OffscreenCanvas`, served from the owner's origin with `Content-Security-Policy: default-src 'none'` (no DOM, no `fetch`/`WebSocket`, no storage), receiving frame inputs solely via `postMessage`, gated behind the explicit owner switch `"This pack runs code"`.
- **No remote pack URLs:** All pack assets must be local to `data/appearance/<name>/`.

### 6. Performance & Accessibility Obligations (Platform-Owned)

- **LCP isolation:** Pack host chunk (`<= 12 KB` gzip, outside the 70 KB public pack budget) is lazy-loaded strictly after first paint and never on the LCP path.
- **Frame-time watchdog:** If frame p95 exceeds `24 ms` over a `2000 ms` rolling window, the platform halves render resolution once; if p95 remains `> 24 ms`, the pack is disabled for the session and falls back to `none`.
- **Automatic pause/fallback:** Pauses on hidden tab (`document.visibilityState === 'hidden'`), `prefers-reduced-motion: reduce`, `navigator.connection.saveData`, `prefers-contrast: more` (forces overlay to `100`), missing WebGL2, or `webglcontextlost`.
- **Visitor control (WCAG 2.2.2):** A visitor-facing `"Pause motion"` control persisted in `localStorage` stops all pack animation immediately.
- **Readability & flashing:** At upload time, the platform computes WCAG contrast of public text tokens against `overlay x palette` across all manifest light/dark stops and rejects any pack below `4.5:1`. **Honest limitation:** static palette-vs-overlay math cannot verify arbitrary procedural shader pixel output or temporal flashing; the upload UI explicitly warns the owner and relies on the visitor-facing Pause control.

### 7. WP-19.3b Implementation Plan & Test Matrix

| Deliverable | Est. Size | Scope |
| --- | --- | --- |
| Pack validator + zip extractor + contrast checker (`apps/api/src/appearance/`) | ~350 LOC | Upload/serve validation, zip slip guard, WCAG 4.5:1 check, asset route |
| Settings UI (`Settings > Appearance > Motion and decoration`) | ~280 LOC | Pack select, clamped sliders, compile log preview, upload/remove, v2 code toggle |
| Public lazy host + Worker/OffscreenCanvas + watchdog (`apps/web/src/client/appearance-host.ts`) | <= 12 KB gzip | Post-FCP loader, WebGL2 host, 24ms p95 watchdog, Pause motion control |
| Example packs (`examples/appearance/time-warp`, `editorial-grain`, `starter-template`) | ~200 LOC | Reference packs outside runtime bundle |

**Required WP-19.3b tests:** schema canaries, 10 malicious manifest fixtures (path traversal `../`, remote URL, `url(` in ornaments, over-size, disallowed CSS property, resolution > 0.5, overlay < 30, `unsafe-eval`, invalid version, missing fields), shader compile failure fallback, slow-shader 24 ms watchdog downscale & disable, WCAG contrast rejection < 4.5:1, and `prefers-reduced-motion` / Pause motion persistence.

## Round 7 Amendments (WP-19.3b)

1. **Not Adopted — Reference No-Scroll Rule:** The reference Spacetime HTML disables vertical page scroll; the platform explicitly rejects this and keeps normal document scrolling (V101).
2. **Declarative Strand Proposal:** Proposed in `docs/design/briefs/appearance-declarative-strand.md` (platform-owned painter configured by manifest `count`, `size`, `drift`, `ink`, zero pack JS; awaiting L decision before implementation). Scripted strands wait for contract v2.
3. **Zip Upload Safety (Streaming):** Upload validation rejects absolute paths, `..`, symlinks, duplicate filenames, `> 8` files, and `> 256 KB` uncompressed total, enforced incrementally while reading (not after extraction).
4. **Portable `colors.firstStop`:** `colors.firstStop` accepts either an absolute year (`1970..2100`) or an offset relative to the owner's earliest entry (`{ offsetYears: number }`).
5. **Private Shader Compile Logs:** WebGL shader compile logs are visible only in the owner's Settings preview, never in public HTTP responses or public browser console logs.
6. **Content-Hash Immutable Serving:** Active pack files are served at `/api/appearance/packs/:id/:hash/:file` with `Cache-Control: public, max-age=31536000, immutable`; the default `'none'` pack emits 0 bytes and makes 0 appearance requests.
7. **Verification Matrix:** Covered by zero-request default network assertion, zip-slip/bomb unit fixtures, and deterministic frozen-time frame test (`?freeze_appearance=1` + `prefers-reduced-motion` + CI software-GL check).
8. **WCAG 2.2.2 Pause Motion Control:** Whenever a pack is active on public pages, a keyboard-reachable `Pause motion` button is visible and remembered in `localStorage`.
9. **Contrast Gate Wording:** The Settings UI retains the exact caveat beside the contrast result: *"The contrast gate at upload does not prove readability of the rendered shader."*
