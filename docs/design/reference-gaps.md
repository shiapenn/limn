# Reference Skin & Motion Gap Audit (WP-19.4a)

This ledger tracks every public mechanism specified in Round 8 Section 4 against the platform state at the start of Round 8 (`main` at `862c68e`). Every row MUST carry a valid status (`missing`, `wrong`, or `present`) enforced by `scripts/docs-check`.

| Mechanism | Reference Target | Status at Start of Round 8 | Closing PR / WP |
| :--- | :--- | :--- | :--- |
| Shell | `100dvh` 3-column grid (`--rail-w` / `1fr` / `--ask-w`), 0px closed width, 340px open (300px at 901–1180px), `grid-template-columns .6s ease`, no border hairlines, per-column scroll | wrong | WP-19.4b |
| Toggle button | 40px top-corner blob (`14px` top, `12px` side), organic morphing radius on hover/open (`.8s ease`), wash fill + accent ink, 8px past-view dot, shifts by `--bar-h` when past bar visible | missing | WP-19.4b |
| Panel body | Fixed `--side-w` inner body so content never reflows during column animation; closed `opacity: 0; translateX(±24px); visibility: hidden`; transitions `.35s` / `.6s ease` | wrong | WP-19.4b |
| Rail header | Small `"Viewing this site as of"` (13px soft) over 26px serif weight-500 date, `padding-left: 66px` to clear toggle; no `"Time rail"` title or tile | wrong | WP-19.4b |
| Reel | Unified strand + titles reel under fixed marker at 26% track height, 12px/month (`84px` min spacing), spring physics (stiffness `38`/`120`, damping `10.5`/`20`), wheel `0.6`, drag threshold `4px`, `48px`/`72px` edge masks | missing | WP-19.4b |
| Node | 15px serif 450 two-line clamp, hover/focus accent + `4px` right shift (`.35s ease`), reading node accent 600, future nodes `opacity .42` + `blur(.7px)` sharpening on hover, 12px gap labels at `75%` opacity | wrong | WP-19.4b |
| As-of bar | Single bar animating `grid-template-rows` `0fr -> 1fr` (`.5s ease`), `60px` height, 100deg accent wash gradient, 8px orb, 17px serif 600 date, 13px note, ink pill button lifting `1px` on hover; zero stacked old notice | wrong | WP-19.4b |
| Travelling | Fast reel motion dims scroller (`opacity .12`, `blur(8px)`, `scale(.965)` over `.45s`/`.6s`) and reveals weight-250 giant year (up to 230px) with 3 blurred (`9px`) accent echoes + 24px serif month | missing | WP-19.4b |
| Content column | Paper background transitioning to translucent `--overlay-page` (timeline open) and `--overlay-travelling` (travelling), header padding transitioning `.6s ease` to clear toggles | wrong | WP-19.4b |
| Ask panel | Radial top-right accent wash over base (translucent `--overlay-side` when timeline open); `"Ask me, as of"` 17px soft over 26px serif date; two text scope tabs with 2px accent underline trace | wrong | WP-19.4b |
| Thread | Newest at bottom, 20px top fade mask, visitor bubble (accent fill, `20/20/5/20` radius, `rise .45s 10px`), reply bubble (mist surface, shadow, `6/24/24/24` radius, `condense .7s 8px blur`), suggestions (`22/22/22/6` radius, `4px` shift) | wrong | WP-19.4b |
| Composer | `26px` radius container with shadow & `1.5px` accent focus ring, auto-grow to `120px`, `40px` round send button, `12px` caption below | wrong | WP-19.4b |
| Background field | Single fixed full-viewport canvas behind all 3 columns & header (`inset: 0`), `opacity: 0` & no RAF loop until timeline opens (`.9s ease` fade-in), 30fps idle throttle, platform-owned declarative motes strand | wrong | WP-19.3b |
| Reduced motion | `@media (prefers-reduced-motion: reduce)` disables all transitions and animations; time stands still | present | WP-19.4b (verified) |
