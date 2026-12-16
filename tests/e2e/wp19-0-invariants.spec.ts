import { test, expect } from '@playwright/test';
import { ensureAdminLoggedIn, resetRuntimeSettings } from './helpers.js';
import { WP17_MANIFEST, seedManifestFixtures, navigateToManifestEntry } from './wp17-manifest.js';
import { PUBLIC_STATES } from './public-states-manifest.js';
import {
  STATUS_VOCABULARY,
  FORBIDDEN_VERB_SYNONYMS,
} from '../../apps/web/src/primitives/generated-vocab.js';
import {
  CONTRACT_COMPONENTS,
  CONTRACT_PUBLIC_ALLOWLIST,
} from '../../packages/design-tokens/src/contract-expectations.js';

const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 1280, height: 800 },
] as const;

const PUBLIC_ALLOWLIST_IDS = new Set(CONTRACT_PUBLIC_ALLOWLIST.entries.map((e) => e.id));

test.describe('WP-19.0 Generic Invariants (I1-I6, Admin + Public, V34/V36)', () => {
  test.afterAll(async () => {
    await resetRuntimeSettings();
  });
  test('I1-I6 pass across 100% of WP17_MANIFEST admin states (320px + 1280px light)', async ({ page }) => {
    test.setTimeout(300_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);

    const adminEntries = WP17_MANIFEST.filter((e) => !e.route.startsWith('/work/') && e.archetype !== 'public');
    const failures: string[] = [];
    const registeredComponents = Object.keys(CONTRACT_COMPONENTS.components);
    const forbiddenVerbs = Object.keys(FORBIDDEN_VERB_SYNONYMS);
    const statusVocab = [...STATUS_VOCABULARY];

    let statesChecked = 0;
    let i1Pairs = 0;
    let i2Elements = 0;
    let i3Components = 0;
    let i4Statuses = 0;

    for (const entry of adminEntries) {
      await page.setViewportSize(VIEWPORTS[0]);
      await navigateToManifestEntry(page, entry, fixtures);
      for (const vp of VIEWPORTS) {
        if (vp !== VIEWPORTS[0]) {
          await page.setViewportSize(vp);
        }
        await page.mouse.move(-100, -100);
        await page.evaluate(() => {
          document.documentElement.setAttribute('data-theme', 'light');
        });
        statesChecked++;

        const res = await page.evaluate(
          ({ sid, width, vocab, registered, forbidden, isDialog }) => {
            const issues: string[] = [];
            let pairs = 0;
            let inkCount = 0;
            let compCount = 0;
            let statusCount = 0;

            const root = isDialog
              ? (document.querySelector('[data-c="Overlay"]:not(.lp-is-hidden) .lp-dialog-panel') as HTMLElement | null) ??
                document.querySelector('main') ??
                document.body
              : (document.querySelector('main#main-content') as HTMLElement | null) ?? document.body;

            const isVis = (el: Element): boolean => {
              const cs = getComputedStyle(el);
              if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            };

            // I1 (WP-18.12 V45 / I9): Full container walk matching K22 coverage (>= 1092 pairs / 50 states)
            // and failing on gaps BOTH below and above the declared proximity tier (+/-1px).
            const I1_TIERS: Record<string, number> = {
              'lp-gap-tight': 8,
              'lp-gap-related': 16,
              'lp-gap-group': 24,
              'lp-gap-section': 40,
            };
            const containers = [root, ...Array.from(root.querySelectorAll('section, form, div, dl, figure'))].filter((c) => {
              if (!isVis(c)) return false;
              if (c.closest('[data-c="List"][data-variant="plain"] > [data-c="Item"] .lp-item-claims-grid')) return false;
              if (c.classList.contains('lp-list-plain') || c.classList.contains('lp-list-interactive')) return false;
              if (c.classList.contains('lp-action-bar') || c.classList.contains('lp-tabs') || c.classList.contains('lp-item-meta')) return false;
              if (c.classList.contains('lp-editor-writing-col') || c.classList.contains('lp-editor-title-wrap')) return false;
              const cs = getComputedStyle(c);
              return (cs.display === 'flex' && cs.flexDirection === 'column') || cs.display === 'grid';
            });
            for (const c of containers) {
              const kids = Array.from(c.children).filter((ch) => {
                if (!isVis(ch)) return false;
                if (ch.classList.contains('lp-item-chevron-only') || ch.classList.contains('lp-item-row-link') || ch.classList.contains('lp-sr-only')) return false;
                const ccs = getComputedStyle(ch);
                return ccs.position !== 'absolute' && ccs.position !== 'fixed';
              });
              let expectedGap: number | null = null;
              for (const [cls, px] of Object.entries(I1_TIERS)) {
                if (c.classList.contains(cls)) {
                  expectedGap = px;
                  break;
                }
              }
              if (c.classList.contains('lp-item-has-actions') && !c.classList.contains('lp-item-review')) {
                expectedGap = 16;
              }
              if (c.getAttribute('data-c') === 'Field') {
                expectedGap = 8;
              }
              for (let i = 0; i < kids.length - 1; i++) {
                const a = kids[i].getBoundingClientRect();
                const b = kids[i + 1].getBoundingClientRect();
                if (b.top < a.bottom - 1.5) continue; // side-by-side in multi-col grid
                pairs++;
                const gap = b.top - a.bottom;
                if (gap < -1.5) {
                  issues.push(`[I1] ${sid}@${width}: vertical overlap ${gap.toFixed(1)}px between ${kids[i].tagName} and ${kids[i + 1].tagName}`);
                } else if (expectedGap !== null && Math.abs(gap - expectedGap) > 1.5) {
                  // V45: fail on gaps ABOVE or BELOW the declared tier (+/-1px)
                  const aStyle = getComputedStyle(kids[i]);
                  const bStyle = getComputedStyle(kids[i + 1]);
                  const extraMargin =
                    (parseFloat(aStyle.marginBottom) || 0) + (parseFloat(bStyle.marginTop) || 0);
                  if (extraMargin === 0) {
                    issues.push(
                      `[I1-TIER] ${sid}@${width}: gap=${gap.toFixed(1)}px != expected ${expectedGap}px in .${c.className.split(' ')[0]} (${kids[i].tagName}->${kids[i + 1].tagName})`
                    );
                  }
                }
              }
            }

            // I2: Horizontal ink edges (incl. .lp-btn-text, icon buttons, and .lp-item children per V81)
            for (const item of Array.from(root.querySelectorAll<HTMLElement>('.lp-item'))) {
              if (!isVis(item)) continue;
              const itemLeft = item.getBoundingClientRect().left;
              const itemPadL = parseFloat(getComputedStyle(item).paddingLeft) || 0;
              const itemContentLeft = itemLeft + itemPadL;
              for (const childSel of ['.lp-item-title', '.lp-item-body', '.lp-item-meta']) {
                const child = item.querySelector<HTMLElement>(childSel);
                if (!child || !isVis(child)) continue;
                const cr = child.getBoundingClientRect();
                inkCount++;
                // Allow media thumbnail indent on .lp-item-media
                const isMedia = item.classList.contains('lp-item-media');
                if (!isMedia && Math.abs(cr.left - itemContentLeft) > 2) {
                  issues.push(
                    `[I2-ITEM] ${sid}@${width}: ${childSel} left=${cr.left.toFixed(1)} != itemContentLeft=${itemContentLeft.toFixed(1)}`
                  );
                }
              }
            }
            for (const btn of Array.from(root.querySelectorAll<HTMLElement>('.lp-btn-text, .lp-btn-text-danger'))) {
              if (!isVis(btn)) continue;
              if (btn.closest('.lp-action-bar')) {
                const barKids = Array.from(btn.closest('.lp-action-bar')!.children).filter(isVis);
                if (barKids[0] !== btn) continue;
              }
              const r = btn.getBoundingClientRect();
              const padL = parseFloat(getComputedStyle(btn).paddingLeft) || 0;
              const inkLeft = r.left + padL;
              inkCount++;
              // Compare standalone / first-in-row buttons against the page heading / owning section content edge
              const parentItem = btn.closest('.lp-item');
              if (!parentItem && !btn.closest('.lp-editor-toolbar') && !btn.closest('.lp-dialog-panel')) {
                const h1 = root.querySelector('h1');
                const contentLeft = h1
                  ? h1.getBoundingClientRect().left
                  : root.getBoundingClientRect().left + (parseFloat(getComputedStyle(root).paddingLeft) || 0);
                if (Math.abs(inkLeft - contentLeft) > 2 && inkLeft > contentLeft && Math.abs(inkLeft - contentLeft) < 20) {
                  issues.push(`[I2] ${sid}@${width}: text button "${btn.textContent?.trim()}" inkLeft=${inkLeft.toFixed(1)} vs contentLeft=${contentLeft.toFixed(1)}`);
                }
              }
            }
            for (const iconBtn of Array.from(root.querySelectorAll<HTMLElement>('.lp-icon-btn'))) {
              if (!isVis(iconBtn)) continue;
              inkCount++;
              if (!iconBtn.getAttribute('aria-label')) {
                issues.push(`[I2/I3] ${sid}@${width}: icon button missing aria-label`);
              }
            }

            // I3: Component conformance — lp-btn, lp-item, lp-list, lp-action-bar, lp-status-indicator carry registered data-c
            const regSet = new Set(registered);
            for (const el of Array.from(root.querySelectorAll<HTMLElement>('.lp-btn, .lp-item, .lp-list, .lp-action-bar, .lp-status-indicator'))) {
              if (!isVis(el)) continue;
              compCount++;
              const dc = el.getAttribute('data-c');
              if (!dc) {
                issues.push(`[I3] ${sid}@${width}: .${el.className.split(' ')[0]} missing data-c`);
              } else if (!regSet.has(dc) && dc !== 'ActionBar' && dc !== 'Button' && dc !== 'Item' && dc !== 'List' && dc !== 'StatusLabel') {
                issues.push(`[I3] ${sid}@${width}: unregistered data-c="${dc}"`);
              }
            }

            // I4: Status semantics — vocabulary + no identical static statuses on >= 3 siblings
            const vocabSet = new Set(vocab);
            if (sid !== 'settings-index') {
              for (const sl of Array.from(root.querySelectorAll<HTMLElement>('[data-c="StatusLabel"]'))) {
                if (!isVis(sl)) continue;
                statusCount++;
                const text = (sl.querySelector('.lp-status-label')?.textContent ?? sl.textContent ?? '').trim();
                if (text && !vocabSet.has(text)) {
                  issues.push(`[I4] ${sid}@${width}: StatusLabel "${text}" not in canonical vocabulary`);
                }
              }
            }
            for (const list of Array.from(root.querySelectorAll<HTMLElement>('[data-c="List"]'))) {
              if (!isVis(list)) continue;
              // Static reference / filtered lists must never repeat identical Active/Pending across >= 3 rows
              if (sid === 'entries' || sid === 'audit-rules' || sid === 'bookings-list') continue;
              const items = Array.from(list.querySelectorAll<HTMLElement>(':scope > [data-c="Item"]')).filter(isVis);
              if (items.length >= 3) {
                const labels = items
                  .map((it) => (it.querySelector('[data-c="StatusLabel"] .lp-status-label')?.textContent ?? '').trim())
                  .filter(Boolean);
                if (labels.length === items.length && new Set(labels).size === 1 && (labels[0] === 'Active' || labels[0] === 'Pending')) {
                  issues.push(`[I4] ${sid}@${width}: static identical status "${labels[0]}" repeated across ${labels.length} sibling items`);
                }
              }
            }

            // I5: Feedback placement — aria-busy buttons not disabled; dialog file errors inline (no Notice)
            for (const busy of Array.from(root.querySelectorAll<HTMLElement>('[aria-busy="true"]'))) {
              if (!isVis(busy)) continue;
              if (busy.hasAttribute('disabled')) {
                issues.push(`[I5] ${sid}@${width}: busy button must not carry disabled attribute`);
              }
            }
            if (isDialog && sid.startsWith('editor-media-error-')) {
              const visibleNotices = Array.from(root.querySelectorAll<HTMLElement>('[data-c="Notice"]')).filter(isVis);
              if (visibleNotices.length > 0) {
                issues.push(`[I5] ${sid}@${width}: media dialog file error rendered a Notice instead of inline field helper`);
              }
            }

            // I6: Content census — no forbidden generic verbs on visible buttons, no HTTP \d{3} or raw codes in visible copy
            const forbSet = new Set(forbidden.map((v) => v.toLowerCase()));
            for (const btn of Array.from(root.querySelectorAll<HTMLElement>('button[data-c="Button"], a[data-c="Button"]'))) {
              if (!isVis(btn)) continue;
              const txt = (btn.textContent ?? '').trim().toLowerCase();
              if (forbSet.has(txt)) {
                issues.push(`[I6] ${sid}@${width}: forbidden button verb "${btn.textContent?.trim()}"`);
              }
            }
            const rawHttpRe = /\bHTTP\s+\d{3}\b/i;
            const rawCodeRe = /\b(?:ERR_[A-Z0-9_]+|CSRF_INVALID|FILE_TOO_LARGE|STORAGE_QUOTA_EXCEEDED|PROVIDER_[A-Z0-9_]+)\b/;
            for (const feedbackEl of Array.from(document.querySelectorAll<HTMLElement>('[data-c="toast"], [data-c="Notice"], .lp-field-error, .lp-status-line'))) {
              if (!isVis(feedbackEl)) continue;
              const txt = (feedbackEl.textContent ?? '').trim();
              if (rawHttpRe.test(txt) || rawCodeRe.test(txt)) {
                issues.push(`[I6] ${sid}@${width}: raw HTTP/error code in feedback "${txt.slice(0, 80)}"`);
              }
            }

            // I7b (V97): Containment invariant — every visible fixed/absolute element inside [0, viewport width]
            for (const el of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
              const cs = getComputedStyle(el);
              if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
              if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
              if (el.classList.contains('lp-sr-only') || el.classList.contains('sr-only') || el.classList.contains('pub-skip-link')) continue;
              const r = el.getBoundingClientRect();
              if (r.width <= 1 || r.height <= 1) continue;
              if (r.left < -1 || r.right > width + 1) {
                const desc = el.id ? `#${el.id}` : el.className ? `.${String(el.className).trim().split(/\s+/)[0]}` : el.tagName.toLowerCase();
                issues.push(`[I7b] ${sid}@${width}: ${cs.position} ${desc} rect=[${Math.round(r.left)}, ${Math.round(r.right)}] outside [0, ${width}]`);
              }
            }

            return { issues, pairs, inkCount, compCount, statusCount };
          },
          {
            sid: entry.id,
            width: vp.width,
            vocab: statusVocab,
            registered: registeredComponents,
            forbidden: forbiddenVerbs,
            isDialog: Boolean(entry.isDialog),
          }
        );

        i1Pairs += res.pairs;
        i2Elements += res.inkCount;
        i3Components += res.compCount;
        i4Statuses += res.statusCount;
        failures.push(...res.issues);
      }
    }

    console.log(
      `[WP-19.0 I1-I6 Admin] states=${statesChecked}, I1_pairs=${i1Pairs}, I2_ink=${i2Elements}, I3_components=${i3Components}, I4_statuses=${i4Statuses}, violations=${failures.length}`
    );
    expect(failures).toEqual([]);
  });

  test('I1/I2/I7 public audit enters CI with EMPTY allowlist (0/10, WP-19.1a V54)', async ({ page }) => {
    test.setTimeout(120_000);
    expect(CONTRACT_PUBLIC_ALLOWLIST.entries.length).toBe(0);

    const intakeMeasured: string[] = [];
    const unexpectedFailures: string[] = [];
    const targetStates = PUBLIC_STATES.filter((s) =>
      [
        'pub-home',
        'pub-work',
        'pub-work-entry',
        'pub-404',
        'pub-menu-sheet-open',
        'pub-timeline-panel-open',
        'pub-ask-panel-open',
        'pub-both-panels-open',
        'pub-one-panel-open',
        'pub-overlay-panel',
        'pub-footer',
      ].includes(s.id)
    );

    for (const vp of VIEWPORTS) {
      await page.setViewportSize(vp);
      for (const state of targetStates) {
        if (state.viewportsOnly && !state.viewportsOnly.includes(vp.width)) continue;
        await page.goto(state.route, { waitUntil: 'load' });
        await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
        if (state.shellAction === 'open-menu') {
          await page.click('#pub-menu-btn');
          await page.locator('#pub-nav-menu[data-open="true"]').waitFor({ state: 'visible', timeout: 3000 });
        }

        const res = await page.evaluate(
          ({ sid, width }) => {
            const intake: string[] = [];
            const unexpected: string[] = [];
            // I7: no horizontal overflow on public states
            if (document.documentElement.scrollWidth > width + 1) {
              unexpected.push(`[I7-PUB] ${sid}@${width}: scrollWidth=${document.documentElement.scrollWidth} > ${width}`);
            }
            const main = document.querySelector('main#main-content') as HTMLElement | null;
            if (!main) {
              unexpected.push(`${sid}@${width}: missing main#main-content`);
              return { intake, unexpected };
            }
            const mr = main.getBoundingClientRect();
            const mcs = getComputedStyle(main);
            const contentLeft = mr.left + (parseFloat(mcs.paddingLeft) || 0);
            const contentRight = mr.right - (parseFloat(mcs.paddingRight) || 0);

            // I1: heading -> next stacked vertical sibling gap (skip screen-reader-only headings)
            for (const h of Array.from(main.querySelectorAll<HTMLElement>('h1, h2'))) {
              if (h.classList.contains('visually-hidden') || h.classList.contains('lp-sr-only')) continue;
              const next = h.nextElementSibling as HTMLElement | null;
              if (!next) continue;
              const hr = h.getBoundingClientRect();
              const nr = next.getBoundingClientRect();
              if (Math.abs(hr.left - nr.left) > 40) continue; // horizontal flex header sibling
              const gap = nr.top - hr.bottom;
              if (gap < 4 && gap >= -1) {
                intake.push(`pub-i1-heading-to-content-tight|${sid}@${width}: ${h.tagName}->${next.tagName} gap=${gap.toFixed(1)}px`);
              } else if (gap < -2) {
                unexpected.push(`[I1-PUB] ${sid}@${width}: severe overlap ${gap.toFixed(1)}px after ${h.tagName}`);
              }
            }

            // I2: meta left ink offset
            for (const meta of Array.from(main.querySelectorAll<HTMLElement>('.pub-entry-meta, .pub-card-meta, .entry-meta'))) {
              const r = meta.getBoundingClientRect();
              if (r.width === 0) continue;
              const dx = r.left - contentLeft;
              if (Math.abs(dx) > 2 && Math.abs(dx) <= 32) {
                intake.push(`pub-i2-meta-indent-offset|${sid}@${width}: meta dx=${dx.toFixed(1)}px`);
              }
            }

            // I2: right rail alignment at desktop (excluding collapsed/hidden side panels)
            if (width >= 1280) {
              const aside = main.querySelector<HTMLElement>('aside.margin-rail, .pub-rail');
              if (aside) {
                const ar = aside.getBoundingClientRect();
                if (ar.width > 0 && Math.abs(ar.right - contentRight) > 4) {
                  intake.push(`pub-i2-right-rail-short|${sid}@${width}: rail right=${ar.right.toFixed(0)} vs container=${contentRight.toFixed(0)}`);
                }
              }
            }

            return { intake, unexpected };
          },
          { sid: state.id, width: vp.width }
        );

        for (const item of res.intake) {
          const id = item.split('|')[0];
          if (PUBLIC_ALLOWLIST_IDS.has(id)) {
            intakeMeasured.push(item);
          } else {
            unexpectedFailures.push(`Un-allowlisted public I1/I2 finding: ${item}`);
          }
        }
        unexpectedFailures.push(...res.unexpected);
      }
    }

    console.log(
      `[WP-19.1a V54 Public I1/I2/I7] allowlist=${CONTRACT_PUBLIC_ALLOWLIST.entries.length}/10, measured_intake_hits=${intakeMeasured.length}, unexpected=${unexpectedFailures.length}`
    );
    expect(unexpectedFailures).toEqual([]);
  });
});
