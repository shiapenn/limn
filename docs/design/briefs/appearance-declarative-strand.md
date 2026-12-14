# Proposal: Declarative Timeline Strand (ADR-027 Amendment 2)

- **Status:** Proposal — awaiting L decision before implementation
- **Context:** Contract v1 appearance packs ship data-only (GLSL fragment shader + allow-listed CSS ornaments) with zero pack JavaScript. Scripted strands (`strand.js`) wait for contract v2 (Web Worker + `OffscreenCanvas` + `default-src 'none'`).
- **Problem:** Without a declarative strand option in v1, the Time warp pack cannot render its drifting ink motes along the Time rail.

## Proposed Manifest Schema (`strand.declarative`)

```json
{
  "strand": {
    "mode": "declarative",
    "count": 240,
    "size": { "min": 1, "max": 7 },
    "drift": { "amplitude": 4, "rate": 0.35 },
    "ink": { "light": "#1e224c", "dark": "#dedeff" }
  }
}
```

## Security & Budget Bounds

- **Zero pack code:** The painter is 100% platform-owned TypeScript; the pack supplies only bounded numbers and validated hex colors.
- **Hard caps:** `count <= 360`, `size.max <= 12`, `drift.amplitude <= 12`, `drift.rate <= 1.0`.
- **Accessibility:** Respects `prefers-reduced-motion` and the public `Pause motion` toggle (WCAG 2.2.2) identically to `background-scene`.
- **Decision requested from L:** Approve `strand.declarative` for v1.1 or defer all timeline strand rendering to contract v2.
