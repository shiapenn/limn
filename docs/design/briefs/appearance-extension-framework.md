# Brief & Threat Model — Appearance Extension Framework (WP-19.3a)

- **Work Package:** WP-19.3a (Spec Only — V138, K178)
- **ADR:** `docs/adr/ADR-027-appearance-extension-framework.md`
- **Contract:** `docs/design/contract/extension-slots.json`
- **Schema:** `docs/design/contract/appearance-manifest.schema.json`

## 1. Settings UI Brief (`Settings > Appearance > Motion and decoration`)

1. **Pack selector:** Dropdown listing `None (default)` plus installed packs under `data/appearance/<name>/`. Selecting `None` guarantees 0 bytes and 0 extra HTTP requests on public pages.
2. **Code execution switch (v2 packs only):** Explicit owner checkbox `"This pack runs code"` (off by default) required before any v2 `timeline-strand` Worker executes.
3. **Parameter sliders:** Dynamically rendered from `manifest.params`, strictly clamped to `[min, max]`, persisted in runtime settings.
4. **Preview & compile log:** Embedded sandbox preview displaying real WebGL2 shader compilation errors if a shader fails to compile; failed slots fall back independently to platform defaults.
5. **Upload & remove:** Zip upload validated synchronously against the JSON schema, size limits (manifest 8 KB, shader 50 KB, strand 20 KB, total 256 KB), zip-slip path traversal guard, ornament property allow-list, and WCAG 4.5:1 contrast check across all palette x overlay stops.

## 2. Threat Model Summary

| Threat | Vector | Mitigation |
| --- | --- | --- |
| Arbitrary JS execution / XSS | Malicious `strand.js` or `new Function` (`unsafe-eval`) | Zero `unsafe-eval`; v1 is data-only; v2 runs `strand.js` in a dedicated Worker + `OffscreenCanvas` with `CSP: default-src 'none'`, postMessage-only inputs, behind `"This pack runs code"` |
| Path traversal / arbitrary file read | `../` or absolute paths in manifest `files` or uploaded zip | Schema regex rejects `..`, leading `/`, and `://`; dedicated asset route serves only active manifest-listed files with fixed MIME + `nosniff` |
| Data exfiltration via CSS | `url(https://...)`, `@import`, `data:` in ornament tokens | Schema + upload validator enforce strict `ornamentAllowedProperties` and reject `url(`, `@import`, `expression(`, `javascript:`, `data:` |
| Remote supply-chain tampering | Fetching packs from remote URLs | Remote pack URLs forbidden; local `data/appearance/<name>/` only |
| GPU DoS / battery drain | Heavy fragment shader or infinite loop | Resolution <= 0.5, lazy load after first paint, `<= 12 KB` gzip host chunk, 24 ms p95 frame-time watchdog (halve resolution -> disable for session), pause on hidden tab / `Save-Data` / `prefers-reduced-motion` |
| Unreadable text / photosensitivity | Low-contrast shader palette or flashing | Upload-time WCAG >= 4.5:1 check on `overlay x palette` (with explicit caveat that live shader pixels & flashing cannot be statically proven), `prefers-contrast: more` forces overlay=100, persistent visitor `"Pause motion"` control (WCAG 2.2.2) |
