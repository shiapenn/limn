# Public Motion & Shape Specification (Generated)

> Generated from `docs/design/contract/motion.json`. Do not edit by hand; run `node scripts/generate-motion-doc`.

## 1. Easing & Duration Ladder

- **Primary settle curve:** `--pub-motion-easing-settle` = `cubic-bezier(0.2, 0.75, 0.15, 1)` — Primary public deceleration curve for grid columns, toggles, panels, as-of bar, messages, and travel scale.

| Step | Duration | Token | Usage |
| :--- | :--- | :--- | :--- |
| `300` | `300ms` | `--pub-motion-duration-300` | Toggle background/color hover, suggestion shift |
| `350` | `350ms` | `--pub-motion-duration-350` | Panel body opacity fade, node hover shift, warp overlay fade |
| `450` | `450ms` | `--pub-motion-duration-450` | Visitor bubble rise, scroller travel opacity/blur, mobile sheet rows |
| `500` | `500ms` | `--pub-motion-duration-500` | As-of bar grid-template-rows reveal, toggle vertical shift, future node sharpen |
| `600` | `600ms` | `--pub-motion-duration-600` | Three-column grid-template-columns, panel translateX, header padding, travel scale |
| `700` | `700ms` | `--pub-motion-duration-700` | Assistant reply condense (blur + rise) |
| `800` | `800ms` | `--pub-motion-duration-800` | Toggle organic border-radius morph, column background overlay transition |
| `900` | `900ms` | `--pub-motion-duration-900` | Full-viewport background field opacity fade-in/out |

## 2. Distances, Blur & Scale

| Category | Name | Token | Value | Usage |
| :--- | :--- | :--- | :--- | :--- |
| Distance | `nudge` | `--pub-motion-distance-nudge` | `4px` | Node title & suggestion hover horizontal shift |
| Distance | `rise` | `--pub-motion-distance-rise` | `10px` | Visitor & reply message entry vertical rise |
| Distance | `panel` | `--pub-motion-distance-panel` | `24px` | Closed side panel body horizontal offset |
| Blur | `future` | `--pub-motion-blur-future` | `0.7px` | Timeline nodes written after current as-of month |
| Blur | `travel` | `--pub-motion-blur-travel` | `8px` | Content scroller blur during fast reel travel and reply condense start |
| Blur | `echo` | `--pub-motion-blur-echo` | `9px` | Trailing accent year echoes during travel warp |
| Scale | `travel` | `--pub-motion-scale-travel` | `0.965` | Content scroller scale while travelling through time |

## 3. Organic & Asymmetric Shape Tokens

| Shape | Token | Value | Usage |
| :--- | :--- | :--- | :--- |
| `toggleRest` | `--pub-radius-toggle-rest` | `46% 54% 52% 48% / 52% 46% 54% 48%` | Top-corner toggle blob at rest |
| `toggleHover` | `--pub-radius-toggle-hover` | `58% 42% 40% 60% / 44% 60% 40% 56%` | Top-corner toggle blob on hover/open |
| `notice` | `--pub-radius-notice` | `26px 18px 30px 20px` | Later-thinking / revisits organic notice block |
| `menu` | `--pub-radius-menu` | `26px 18px 28px 22px` | Compact navigation popover menu |
| `sheet` | `--pub-radius-sheet` | `26px 22px 0 0` | Mobile bottom sheet top corners (<= 900px) |
| `composer` | `--pub-radius-composer` | `26px` | Ask composer outer container |
| `bubbleVisitor` | `--pub-radius-bubble-visitor` | `20px 20px 5px 20px` | Visitor question bubble |
| `bubbleReply` | `--pub-radius-bubble-reply` | `6px 24px 24px 24px` | Assistant answer bubble |
| `bubbleSuggest` | `--pub-radius-bubble-suggest` | `22px 22px 22px 6px` | Owner-authored suggested prompt chip |

## 4. Timeline Reel Spring & Input Constants

| Constant | Value |
| :--- | :--- |
| `pxPerMonth` | `12` |
| `pxPerMonthShort` | `7` |
| `minSpacingPx` | `84` |
| `minSpacingShortPx` | `66` |
| `markerRatio` | `0.26` |
| `wheelSpeed` | `0.6` |
| `dragThresholdPx` | `4` |
| `springStiffness` | `38` |
| `springDamping` | `10.5` |
| `dragStiffness` | `120` |
| `dragDamping` | `20` |
| `idleFps` | `30` |
| `disturbanceDecaySec` | `2.4` |

## 5. Motion Patterns, Reduced-Motion & Frame Strips

**Reduced motion rule:** Under `@media (prefers-reduced-motion: reduce)`, all transitions and keyframe animations are disabled (`animation: none; transition: none`), reel jumps settle immediately to target month, and appearance shader `u_time` stands still.

| Pattern | What Moves | Why | Tokens | Must Not Move | Harness Frame Strip |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Toggle Hover Morph** (`toggle-hover`) | Corner toggle border-radius, background wash, and icon ink | Signals interactive affordance without hard boxes or borders | `--pub-motion-duration-300`, `--pub-motion-duration-800` | When prefers-reduced-motion: reduce is active | `strip-toggle-hover.png` |
| **Time Rail Open & Close** (`rail-open-close`) | Shell grid-template-columns (0 -> side-w), rail body opacity & translateX(-24px -> 0), header padding | Preserves reading continuity while revealing chronological navigation | `--pub-motion-duration-350`, `--pub-motion-duration-600` | Inner rail content must never reflow width during animation | `strip-rail-open-close.png` |
| **Ask Panel Open & Close** (`ask-open-close`) | Shell grid-template-columns (0 -> side-w), ask body opacity & translateX(+24px -> 0), header padding | Opens scoped conversation beside the current page without a modal jump | `--pub-motion-duration-350`, `--pub-motion-duration-600` | Inner ask content must never reflow width during animation | `strip-ask-open-close.png` |
| **As-Of Bar Reveal & Dismiss** (`asof-bar`) | As-of bar grid-template-rows (0fr <-> 1fr) and closed corner toggles translateY | Clarifies temporal viewing state without jarring layout jump | `--pub-motion-duration-500` | Never stack a second revision notice beneath the bar | `strip-asof-bar.png` |
| **Ask Message Entry (Rise & Condense)** (`ask-answer`) | Visitor bubble rises 10px; reply condenses from 8px blur + 8px rise | Distinguishes visitor turn from synthesized cited answer | `--pub-motion-duration-450`, `--pub-motion-duration-700` | Prior turns must not re-animate when scope or date changes | `strip-ask-answer.png` |
| **Reel Scroll, Drag & Travel Warp** (`reel-scroll-travel`) | Unified reel spring under fixed 26% marker; scroller dims/blurs/scales; warp year echoes trail | Makes temporal distance tangible while hiding intermediate page thrash | `--pub-motion-duration-450`, `--pub-motion-duration-600` | Under reduced motion, reel jumps directly to target month and warp stays off | `strip-reel-travel.png` |
| **Appearance Background Field** (`background-field`) | Fixed viewport shader opacity (0 -> 1 over 900ms) and translucent column overlays | Activates ambient field only when exploring time; default has zero decoration | `--pub-motion-duration-900`, `--pub-motion-duration-800` | Must remain opacity 0 with RAF loop stopped whenever timeline is closed | `strip-background-field.png` |
