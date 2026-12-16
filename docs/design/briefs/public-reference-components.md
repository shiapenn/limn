# Public Reference Component Specifications (WP-19.4b)

Every public component introduced or reshaped for Round 8 reference parity is specified below with anatomy, states, tokens, motion, keyboard/screen-reader contract, and do/don't rules.

## 1. Toggle (`data-c="Toggle"`)
- **Anatomy:** `40x40` top-corner button (`.pub-blob-btn`) containing 20px stroke SVG glyph + mobile close SVG.
- **States:** Rest, hover/focus, open (`aria-expanded="true"`), past-view closed (8px accent `::after` dot, shifted down by `--pub-size-bar-h`).
- **Tokens:** `--pub-size-toggle-btn`, `--pub-radius-toggle-rest`, `--pub-radius-toggle-hover`, `--pub-color-accent-wash`, `--pub-color-accent-ref-primary`, `--pub-motion-duration-300`, `--pub-motion-duration-500`, `--pub-motion-duration-800`, `--pub-motion-easing-settle`.
- **Keyboard / SR:** Standard `<button>` with `aria-expanded` & `aria-controls`; `focus-visible` 2px accent ring.
- **Do / Don't:** Do keep 40px hit target and organic radius morph; don't draw a box border or keep a 40px gutter when closed.

## 2. SidePanel (`data-c="SidePanel"`)
- **Anatomy:** Grid track (`.pub-rail` / `.pub-ask`, width `0` closed, `--pub-size-side-open` open) + fixed-width inner body (`.pub-rail-body` / `.pub-ask-body`).
- **States:** Closed (`opacity: 0; transform: translateX(±24px); visibility: hidden; inert`), open (`opacity: 1; transform: none; visibility: visible`), mobile bottom sheet (`<= 900px`, `62dvh`, `--pub-radius-sheet`).
- **Tokens:** `--pub-size-side-open`, `--pub-size-side-open-narrow`, `--pub-motion-distance-panel`, `--pub-motion-duration-350`, `--pub-motion-duration-600`, `--pub-color-surface-base`, `--pub-color-accent-wash`, `--pub-overlay-side`.
- **Keyboard / SR:** `inert` when closed so Tab never enters hidden controls; `Esc` closes and returns focus to opener.
- **Do / Don't:** Do separate by tonal step and radial wash; don't add 1px column divider hairlines.

## 3. TimeReel, Node, Gap, Marker (`data-c="TimeReel"`)
- **Anatomy:** `.pub-rail-head` (`"You are in"` 13px soft over 26px serif 500 date, `padding-left: 66px`) + `.pub-track` (masked `48px` top / `72px` bottom) containing default `.pub-strand` line/dots, `.pub-nodes` (`<ol>`), `.pub-node` items, `.pub-gap` labels, and `.pub-handle` marker ring at 26% height.
- **States:** Default, hovered/focused node (+4px right shift, accent), reading node (accent 600), future node (`opacity: 0.42; filter: blur(0.7px)`, sharpens on hover), dragging.
- **Tokens:** `--pub-motion-distance-nudge`, `--pub-motion-blur-future`, `--pub-motion-duration-350`, `--pub-motion-duration-500`, `--pub-color-border-ref-line`.
- **Keyboard / SR:** `.pub-handle` has `role="slider"`, `aria-valuemin/max/now/valuetext`, Up/Down/PageUp/PageDown/Home/End; node buttons focusable and reveal on focus.
- **Do / Don't:** Do move strand and titles as one spring reel; don't render a `"Time rail"` heading or tile.

## 4. AsOfBar (`data-c="AsOfBar"`)
- **Anatomy:** `.pub-asof` grid row wrapper (`0fr <-> 1fr`) + `.pub-asof-inner` (`60px` wash gradient) containing `.pub-asof-orb`, `.pub-asof-text` (`<b>` + `<small>`), and `.pub-pill` (`"Return to now"`).
- **States:** Hidden (`0fr`, `inert`), visible (`1fr`, `role="status"`).
- **Tokens:** `--pub-size-bar-h`, `--pub-motion-duration-500`, `--pub-motion-easing-settle`, `--pub-color-accent-ref-primary`, `--pub-color-surface-ref-paper`.
- **Keyboard / SR:** `inert` when collapsed; `"Return to now"` is keyboard focusable when visible.
- **Do / Don't:** Do render at most one bar; don't stack a second revision banner below it.

## 5. TravelOverlay (`data-c="TravelOverlay"`)
- **Anatomy:** `.pub-warp` centered overlay over `.pub-scroller` showing 4 stacked `.pub-warp-years span` (3 blurred 9px accent echoes + 1 sharp ink year) + `.pub-warp-month`.
- **States:** Hidden at rest; active while `.travelling` (scroller drops to `opacity: .12`, `blur(8px)`, `scale(.965)`).
- **Tokens:** `--pub-motion-blur-travel`, `--pub-motion-blur-echo`, `--pub-motion-scale-travel`, `--pub-motion-duration-350`, `--pub-motion-duration-450`, `--pub-motion-duration-600`.
- **Keyboard / SR:** `aria-hidden="true"`, `pointer-events: none`; suppressed under reduced motion.
- **Do / Don't:** Do update page content only after travel settles; don't flash intermediate renders while scrolling fast.

## 6. ScopeTabs (`data-c="ScopeTabs"`)
- **Anatomy:** `.pub-scope` (`role="radiogroup"`) with two `<button role="radio">` tabs (`This entry`, `Everything`) and `::after` 2px accent underline trace.
- **States:** Checked (`aria-checked="true"`, bold ink + underline), unchecked (soft), disabled (`opacity: 0.4` on non-entry pages).
- **Tokens:** `--pub-border-indicator`, `--pub-color-accent-ref-primary`, `--pub-color-text-ref-ink`, `--pub-color-text-ref-soft`.
- **Keyboard / SR:** `role="radiogroup"` / `role="radio"`, `aria-checked`, Arrow keys toggle scope.
- **Do / Don't:** Do use plain text tabs + underline trace; don't wrap in a segmented pill box.

## 7. ChatMessage (`data-c="ChatMessage"`)
- **Anatomy:** Visitor bubble (`.pub-q`, right-aligned accent fill) and reply bubble (`.pub-a`, left-aligned mist surface with optional `.when`, prose, `.cite` links, and `.compare` link); owner-authored `.pub-suggest` chips.
- **States:** Visitor entry (`rise` 450ms), reply entry (`condense` 700ms), pending, error, no-answer, rate-limited, resting.
- **Tokens:** `--pub-radius-bubble-visitor`, `--pub-radius-bubble-reply`, `--pub-radius-bubble-suggest`, `--pub-color-surface-mist`, `--pub-elevation-ref-shadow`, `--pub-motion-duration-450`, `--pub-motion-duration-700`, `--pub-motion-distance-rise`, `--pub-motion-blur-travel`.
- **Keyboard / SR:** Thread uses `role="log" aria-live="polite"`; citations are standard links.
- **Do / Don't:** Do show welcome caption once below composer; don't duplicate it as a bordered welcome card.

## 8. Composer (`data-c="Composer"`)
- **Anatomy:** `.pub-composer` (`26px` radius container with shadow & focus ring) containing auto-growing `<textarea>` (`max-height: 120px`) + `40px` round accent send button, optional `.pub-narrow` chips above, and single `.pub-fine` caption below.
- **States:** Idle, focused (`1.5px` accent ring), busy (`aria-busy="true"`), disabled (empty portfolio).
- **Tokens:** `--pub-radius-composer`, `--pub-size-composer-ref-max`, `--pub-size-toggle-btn`, `--pub-color-surface-ref-paper`, `--pub-elevation-ref-shadow`.
- **Keyboard / SR:** Enter submits, Shift+Enter inserts newline, IME composition respected; `aria-describedby` explains disabled state.
- **Do / Don't:** Do keep send button inside the rounded container; don't show a resize handle.

## 9. BackgroundField (`data-c="BackgroundField"`)
- **Anatomy:** Single fixed `<canvas id="pub-appearance-canvas" class="pub-field">` (`inset: 0; width: 100%; height: 100%`) behind all 3 columns and header.
- **States:** Default (absent / 0 DOM / 0 requests), pack enabled + timeline closed (`opacity: 0`, RAF stopped), pack enabled + timeline open (`opacity: 1` over `900ms`, 30fps idle throttle), reduced motion / paused (`u_time` frozen).
- **Tokens:** `--pub-motion-duration-900`, `--pub-motion-easing-settle`, `--pub-overlay-page`, `--pub-overlay-travelling`, `--pub-overlay-side`.
- **Keyboard / SR:** `aria-hidden="true"`, `pointer-events: none`; keyboard-reachable `Pause motion` button satisfies WCAG 2.2.2.
- **Do / Don't:** Do make all columns & header translucent via overlay tokens; don't clip the canvas inside the middle column.

## 10. ValueChips (`data-c="ValueChips"`)
- **Anatomy:** `.pub-narrow-chips` (`role="group"`) rendered directly above `.pub-composer` containing toggleable `.pub-narrow-chip` `<button>` elements sourced from entry facet key-value pairs.
- **States:** Empty (`:empty` hidden), rest (`aria-pressed="false"`, 1px hairline inset shadow), pressed (`aria-pressed="true"`, accent wash fill + accent hairline + accent 600 text).
- **Tokens:** `--pub-radius-pill`, `--pub-border-hairline`, `--pub-color-border-ref-line`, `--pub-color-accent-wash`, `--pub-color-accent-ref-primary`, `--pub-color-text-ref-soft`, `--pub-font-size-caption`.
- **Keyboard / SR:** Standard `<button type="button" aria-pressed="false|true">` inside `role="group"`; hidden when Ask scope switches to `everything`.
- **Do / Don't:** Do surface entry facet values directly above the composer as lightweight chips; don't hide them behind a separate "Narrow" popover trigger.
