import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureAdminLoggedIn } from './helpers.js';
import { WP17_MANIFEST, seedManifestFixtures, navigateToManifestEntry } from './wp17-manifest.js';

const CONTRACT_DIR = join(process.cwd(), 'docs', 'design', 'contract');

function loadContractJson<T = Record<string, unknown>>(name: string): T {
  return JSON.parse(readFileSync(join(CONTRACT_DIR, name), 'utf8')) as T;
}

test.describe('WP-18.12 Invariants & Checks (I7-I9, K68-K74)', () => {
  test('I7 & I9: no horizontal overflow (320/1280/1920) and I1 coverage guard (>= 1092 vertical pairs across 50 states x 2 viewports)', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);

    const viewports = [
      { width: 320, height: 640 },
      { width: 1280, height: 800 },
      { width: 1920, height: 900 },
    ];
    const adminEntries = WP17_MANIFEST.filter((e) => !e.route.startsWith('/work/') && e.archetype !== 'public');
    const violations: string[] = [];
    let i9Pairs = 0;

    for (const entry of adminEntries) {
      await page.setViewportSize(viewports[0]);
      await navigateToManifestEntry(page, entry, fixtures);
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));

      for (const vp of viewports) {
        if (vp !== viewports[0]) {
          await page.setViewportSize(vp);
        }
        const res = await page.evaluate(
          ({ sid, width, isDialog, countI9 }) => {
            const errs: string[] = [];
            const docSw = document.documentElement.scrollWidth;
            if (docSw > width + 1) {
              errs.push(`[I7-DOC] ${sid}@${width}: documentElement.scrollWidth=${docSw} > ${width}`);
            }
            const root = isDialog
              ? (document.querySelector('[data-c="Overlay"]:not([hidden]) .lp-dialog-panel') as HTMLElement | null) ??
                (document.querySelector('main#main-content') as HTMLElement | null) ??
                document.body
              : (document.querySelector('main#main-content') as HTMLElement | null) ?? document.body;
            const rootRect = root.getBoundingClientRect();
            const items = Array.from(root.querySelectorAll<HTMLElement>('[data-c="Item"], .lp-item-meta, .lp-item-meta-field'));
            for (const el of items) {
              const cs = getComputedStyle(el);
              if (cs.display === 'none' || cs.visibility === 'hidden') continue;
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) continue;
              const container = (el.closest('[data-c="Item"]') as HTMLElement | null) ?? root;
              const cr = container.getBoundingClientRect();
              const maxRight = Math.max(cr.right, rootRect.right, width);
              if (r.right > cr.right + 2 || r.right > width + 1) {
                errs.push(
                  `[I7-EL] ${sid}@${width}: ${el.tagName}.${el.className.split(' ')[0]} right=${r.right.toFixed(1)} > container=${maxRight.toFixed(1)}`
                );
              }
            }
            let pairs = 0;
            if (countI9) {
              const isVis = (el: Element): boolean => {
                const cs = getComputedStyle(el);
                if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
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
                for (let i = 0; i < kids.length - 1; i++) {
                  const a = kids[i].getBoundingClientRect();
                  const b = kids[i + 1].getBoundingClientRect();
                  if (b.top >= a.bottom - 1.5) pairs++;
                }
              }
            }
            return { errs, pairs };
          },
          { sid: entry.id, width: vp.width, isDialog: Boolean(entry.isDialog), countI9: vp.width === 320 || vp.width === 1280 }
        );
        violations.push(...res.errs);
        i9Pairs += res.pairs;
      }
    }

    console.log(`[I7] violations=${violations.length}` + (violations.length ? '\n' + violations.slice(0, 15).join('\n') : ''));
    console.log(`[I9] I1 pairs on ${adminEntries.length} states x 2 viewports = ${i9Pairs} (required >= 1092)`);
    expect(violations).toEqual([]);
    expect(i9Pairs).toBeGreaterThanOrEqual(1092);
  });

  test('I8: no clipped focusable controls in dialogs at 320x568 without scroll affordance', async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);

    const dialogEntries = WP17_MANIFEST.filter((e) => e.isDialog);
    const violations: string[] = [];

    for (const entry of dialogEntries) {
      await page.setViewportSize({ width: 320, height: 568 });
      await navigateToManifestEntry(page, entry, fixtures);

      const res = await page.evaluate((sid) => {
        const errs: string[] = [];
        const panel = document.querySelector<HTMLElement>('[data-c="Overlay"]:not([hidden]) .lp-dialog-panel');
        if (!panel) {
          errs.push(`[I8] ${sid}@320x568: no visible dialog panel`);
          return errs;
        }
        const body = panel.querySelector<HTMLElement>('.lp-dialog-body') ?? panel;
        const footer = panel.querySelector<HTMLElement>('.lp-dialog-footer');
        const bodyRect = body.getBoundingClientRect();
        const isScrollable = body.scrollHeight > body.clientHeight + 2;
        const hasAffordance =
          isScrollable &&
          (body.getAttribute('data-scrollable') === 'true' ||
            panel.getAttribute('data-scrollable') === 'true' ||
            (footer != null &&
              parseFloat(getComputedStyle(footer).borderTopWidth || '0') >= 1 &&
              (getComputedStyle(footer).position === 'sticky' || getComputedStyle(body).overflowY === 'auto' || getComputedStyle(body).overflowY === 'scroll')));

        const focusables = Array.from(
          body.querySelectorAll<HTMLElement>('input:not([type="hidden"]):not(.lp-sr-only), textarea, select, button, a[href]')
        );
        const footerRect = footer ? footer.getBoundingClientRect() : null;
        for (const el of focusables) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          // V81: Measure visible Choice label instead of visually hidden 16px input
          const measureEl = el.classList.contains('lp-choice-input') ? (el.closest<HTMLElement>('.lp-choice') ?? el) : el;
          const r = measureEl.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const clippedBottom = r.bottom > bodyRect.bottom + 1 || r.bottom > window.innerHeight + 1;
          const clippedTop = r.top < bodyRect.top - 1;
          if ((clippedBottom || clippedTop) && !hasAffordance) {
            errs.push(
              `[I8] ${sid}@320x568: focusable #${el.id || el.tagName} clipped (top=${r.top.toFixed(0)}, bottom=${r.bottom.toFixed(0)}, bodyBottom=${bodyRect.bottom.toFixed(0)}, vh=${window.innerHeight}) without scroll affordance`
            );
          }
          // V81: If scrolled to bottom, control must not be occluded by sticky footer
          if (isScrollable && footerRect) {
            const origScroll = body.scrollTop;
            body.scrollTop = body.scrollHeight;
            const afterRect = measureEl.getBoundingClientRect();
            const afterFooter = footer!.getBoundingClientRect();
            body.scrollTop = origScroll;
            if (afterRect.bottom > afterFooter.top + 1 && afterRect.top < afterFooter.bottom) {
              errs.push(
                `[I8-OCCLUDED] ${sid}@320x568: control #${el.id || el.tagName} bottom=${afterRect.bottom.toFixed(0)} occluded by sticky footer top=${afterFooter.top.toFixed(0)} after scroll`
              );
            }
          }
        }
        // Also check footer itself is fully within viewport (never pushed off-screen)
        if (footer) {
          const fr = footer.getBoundingClientRect();
          if (fr.bottom > window.innerHeight + 1) {
            errs.push(
              `[I8-FOOTER] ${sid}@320x568: dialog footer bottom=${fr.bottom.toFixed(0)} exceeds viewport height=${window.innerHeight}`
            );
          }
        }
        return errs;
      }, entry.id);
      violations.push(...res);
    }

    console.log(`[I8] violations=${violations.length}` + (violations.length ? '\n' + violations.join('\n') : ''));
    expect(violations).toEqual([]);
  });

  test('K68 & K69: dialog in-progress has one feedback channel and SVG spinner (never text ellipsis)', async ({ page }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);

    const entry = WP17_MANIFEST.find((e) => e.id === 'editor-media-uploading')!;
    await page.setViewportSize({ width: 1280, height: 800 });
    await navigateToManifestEntry(page, entry, fixtures);

    const res = await page.evaluate(() => {
      const k68: string[] = [];
      const k69: string[] = [];
      const panel = document.querySelector<HTMLElement>('#ref-media-dialog .lp-dialog-panel');
      if (!panel) return { k68: ['missing dialog'], k69: ['missing dialog'] };

      const busyBtn = panel.querySelector<HTMLElement>('[aria-busy="true"]');
      if (!busyBtn) {
        k68.push('no busy button found');
        k69.push('no busy button found');
        return { k68, k69 };
      }

      // K68: no visible status line next to a busy button
      for (const sl of Array.from(panel.querySelectorAll<HTMLElement>('.lp-status-line, [role="status"]'))) {
        if (sl.classList.contains('lp-sr-only')) continue;
        const cs = getComputedStyle(sl);
        const r = sl.getBoundingClientRect();
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && sl.textContent?.trim()) {
          k68.push(`[K68] visible status line "${sl.textContent.trim()}" rendered alongside busy button`);
        }
      }

      // K69: busy button has a spinner SVG/element and NEVER a text ellipsis glyph as spinner
      const staticEllipsis = busyBtn.querySelector<HTMLElement>('.lp-btn-spinner-static');
      if (staticEllipsis) {
        k69.push(`[K69] busy button contains .lp-btn-spinner-static ("${staticEllipsis.textContent?.trim()}")`);
      }
      const btnText = (busyBtn.textContent ?? '').trim();
      if (/^\.{2,3}\s|^…\s/.test(btnText)) {
        k69.push(`[K69] busy button text starts with ellipsis glyph: "${btnText}"`);
      }
      const spinnerSvg = busyBtn.querySelector('svg');
      if (!spinnerSvg) {
        k69.push('[K69] busy button missing SVG spinner icon');
      }
      return { k68, k69 };
    });

    console.log(`[K68] violations=${res.k68.length} ${res.k68.join(' | ')}`);
    console.log(`[K69] violations=${res.k69.length} ${res.k69.join(' | ')}`);
    expect(res.k68).toEqual([]);
    expect(res.k69).toEqual([]);
  });

  test('K70: media Item action row aligns to text column (+/-1px) and bulk action hidden when N < 2', async ({ page }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);

    const entry = WP17_MANIFEST.find((e) => e.id === 'media-unused')!;
    await page.setViewportSize({ width: 1280, height: 800 });
    await navigateToManifestEntry(page, entry, fixtures);

    const violations = await page.evaluate(() => {
      const errs: string[] = [];
      const items = Array.from(document.querySelectorAll<HTMLElement>('#media-list-container [data-c="Item"]'));
      for (const item of items) {
        const title = item.querySelector<HTMLElement>('.lp-item-title');
        const delBtn = item.querySelector<HTMLElement>('[data-media-delete]');
        if (title && delBtn) {
          const titleLeft = title.getBoundingClientRect().left;
          const btnRect = delBtn.getBoundingClientRect();
          const btnPad = parseFloat(getComputedStyle(delBtn).paddingLeft) || 0;
          const btnInkLeft = btnRect.left + btnPad;
          if (Math.abs(btnInkLeft - titleLeft) > 1.5) {
            errs.push(
              `[K70-ALIGN] media Delete inkLeft=${btnInkLeft.toFixed(1)}px != textCol=${titleLeft.toFixed(1)}px (delta=${(btnInkLeft - titleLeft).toFixed(1)}px)`
            );
          }
        }
      }
      const bulkBtn = document.getElementById('btn-media-remove-unused') || document.getElementById('btn-media-delete-unused');
      if (items.length < 2 && bulkBtn) {
        const cs = getComputedStyle(bulkBtn);
        const r = bulkBtn.getBoundingClientRect();
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0) {
          errs.push(`[K70-BULK] bulk delete button visible when unused count N=${items.length} (< 2)`);
        }
      }
      return errs;
    });

    console.log(`[K70] violations=${violations.length} ${violations.join(' | ')}`);
    expect(violations).toEqual([]);
  });

  test('K71: import-review (Step 2 Settings) gap table equals V41 relations within +/-1px and action order', async ({ page }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);

    const entry = WP17_MANIFEST.find((e) => e.id === 'import-review')!;
    await page.setViewportSize({ width: 1280, height: 800 });
    await navigateToManifestEntry(page, entry, fixtures);

    const violations = await page.evaluate(() => {
      const errs: string[] = [];
      const settingsPanel = document.getElementById('import-step-settings');
      if (!settingsPanel) return ['[K71] missing #import-step-settings'];

      const item = settingsPanel.querySelector<HTMLElement>('#import-settings-files-list [data-c="Item"]');
      if (!item) return ['[K71] no uploaded file item found in #import-settings-files-list'];

      const title = item.querySelector<HTMLElement>('.lp-item-title');
      const subtitle = item.querySelector<HTMLElement>('.lp-item-subtitle');
      const header = settingsPanel.querySelector<HTMLElement>('[data-c="SectionHeader"], .lp-section-header');
      const summary = document.getElementById('import-settings-summary');
      const filesList = document.getElementById('import-settings-files-list');
      const visSection = document.getElementById('import-vis-section');
      const detailsSection = document.getElementById('import-details-section');
      const actionBar = settingsPanel.querySelector<HTMLElement>('[data-c="ActionBar"][data-level="page"]');

      if (!title || !subtitle || !header || !summary || !filesList || !visSection || !detailsSection || !actionBar) {
        errs.push('[K71] missing expected import-step-settings parts');
        return errs;
      }

      const rt = title.getBoundingClientRect();
      const rs = subtitle.getBoundingClientRect();
      const gTitleSubtitle = Math.round(rs.top - rt.bottom);
      if (Math.abs(gTitleSubtitle - 4) > 1) errs.push(`[K71] title->subtitle=${gTitleSubtitle}px (expected 4px S1)`);
      if (Math.abs(rs.left - rt.left) > 1) {
        errs.push(`[K71-H] subtitle left=${rs.left.toFixed(1)}px != title left=${rt.left.toFixed(1)}px`);
      }

      const rh = header.getBoundingClientRect();
      const rsum = summary.getBoundingClientRect();
      const rfl = filesList.getBoundingClientRect();
      const gHeaderSummary = Math.round(rsum.top - rh.bottom);
      const gSummaryList = Math.round(rfl.top - rsum.bottom);
      if (Math.abs(gHeaderSummary - 16) > 1) errs.push(`[K71] header->summary=${gHeaderSummary}px (expected 16px S3)`);
      if (Math.abs(gSummaryList - 16) > 1) errs.push(`[K71] summary->filesList=${gSummaryList}px (expected 16px S3)`);

      const rvis = visSection.getBoundingClientRect();
      const rdet = detailsSection.getBoundingClientRect();
      const ra = actionBar.getBoundingClientRect();
      const gVisDetails = Math.round(rdet.top - rvis.bottom);
      const gDetailsActions = Math.round(ra.top - rdet.bottom);
      if (Math.abs(gVisDetails - 24) > 1) errs.push(`[K71] vis->details=${gVisDetails}px (expected 24px S4)`);
      if (Math.abs(gDetailsActions - 24) > 1) errs.push(`[K71] details->ActionBar=${gDetailsActions}px (expected 24px S4)`);

      const actionLabels = Array.from(actionBar.querySelectorAll('button')).map((b) => (b.textContent ?? '').trim());
      if (actionLabels.join('|') !== 'Import 2 files|Previous') {
        errs.push(`[K71] action bar buttons="${actionLabels.join(' | ')}" (expected "Import 2 files | Previous")`);
      }

      return errs;
    });

    console.log(`[K71] violations=${violations.length} ${violations.join(' | ')}`);
    expect(violations).toEqual([]);
  });

  test('K72: StatusLabel dot only for non-neutral tones; tone read from vocabulary.json', async ({ page }) => {
    test.setTimeout(60_000);
    await ensureAdminLoggedIn(page);
    const vocab = loadContractJson<{ statusTones?: Record<string, string>; statusVocabulary: string[] }>('vocabulary.json');
    const violations: string[] = [];

    if (!vocab.statusTones || typeof vocab.statusTones !== 'object') {
      violations.push('[K72-CONTRACT] vocabulary.json missing statusTones map');
    }
    if (vocab.statusVocabulary.includes('Latest')) {
      violations.push('[K72-CONTRACT] vocabulary.json still contains deleted term "Latest"');
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/_gallery', { waitUntil: 'load' });
    const domViolations = await page.evaluate((tonesMap) => {
      const errs: string[] = [];
      const labels = Array.from(document.querySelectorAll<HTMLElement>('[data-c="StatusLabel"]'));
      for (const el of labels) {
        const text = (el.querySelector('.lp-status-label')?.textContent ?? el.textContent ?? '').trim();
        const dot = el.querySelector<HTMLElement>('.lp-status-dot');
        const expectedTone = tonesMap?.[text] ?? (dot?.classList.contains('lp-status-dot-neutral') ? 'neutral' : 'unknown');
        if (expectedTone === 'neutral' && dot) {
          errs.push(`[K72-DOT] neutral StatusLabel "${text}" rendered a dot`);
        }
        if (expectedTone !== 'neutral' && expectedTone !== 'unknown' && !dot) {
          errs.push(`[K72-DOT] non-neutral (${expectedTone}) StatusLabel "${text}" missing dot`);
        }
      }
      return errs;
    }, vocab.statusTones ?? null);
    violations.push(...domViolations);

    console.log(`[K72] violations=${violations.length}` + (violations.length ? '\n' + violations.slice(0, 10).join('\n') : ''));
    expect(violations).toEqual([]);
  });

  test('K73: field roles — typography.json declares field-value/field-placeholder and every Field maps to them', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await ensureAdminLoggedIn(page);
    const typo = loadContractJson<{ roles: Record<string, unknown> }>('typography.json');
    const violations: string[] = [];

    if (!typo.roles['field-value']) violations.push('[K73-CONTRACT] typography.json missing field-value role');
    if (!typo.roles['field-placeholder']) violations.push('[K73-CONTRACT] typography.json missing field-placeholder role');

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/pages', { waitUntil: 'load' });
    const domViolations = await page.evaluate(() => {
      const errs: string[] = [];
      for (const inp of Array.from(document.querySelectorAll<HTMLElement>('[data-c="Field"] .lp-input'))) {
        const cs = getComputedStyle(inp);
        const fs = parseFloat(cs.fontSize);
        if (Math.abs(fs - 16) > 0.5) {
          errs.push(`[K73-ROLE] #${inp.id} fontSize=${fs}px (expected 16px for field-value)`);
        }
      }
      return errs;
    });
    violations.push(...domViolations);

    console.log(`[K73] violations=${violations.length} ${violations.join(' | ')}`);
    expect(violations).toEqual([]);
  });

  test('K74: sheet width equals requested viewport and video readyState >= 3 before capture', async ({ page }) => {
    test.setTimeout(60_000);
    await ensureAdminLoggedIn(page);
    const fixtures = await seedManifestFixtures(page);
    const entry = WP17_MANIFEST.find((e) => e.id === 'media-all')!;
    await page.setViewportSize({ width: 320, height: 640 });
    await navigateToManifestEntry(page, entry, fixtures);

    // V47: wait for video canplay (readyState >= 3), pause, then capture
    await page.evaluate(async () => {
      const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('video'));
      await Promise.all(
        videos.map(
          (v) =>
            new Promise<void>((resolve) => {
              if (v.readyState >= 3) {
                v.pause();
                resolve();
                return;
              }
              const done = () => {
                v.pause();
                resolve();
              };
              v.addEventListener('canplay', done, { once: true });
              v.addEventListener('error', () => resolve(), { once: true });
              v.load();
              setTimeout(done, 4000);
            })
        )
      );
    });

    const violations: string[] = [];
    const buf = await page.screenshot({ fullPage: true });
    // PNG IHDR width is at bytes 16..19 big-endian
    const pngWidth = buf.readUInt32BE(16);
    if (pngWidth !== 320) {
      violations.push(`[K74-WIDTH] media-all@320 captured width=${pngWidth}px != requested 320px`);
    }
    const videoStates = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLVideoElement>('video')).map((v) => ({
        src: v.getAttribute('src') || '',
        readyState: v.readyState,
      }))
    );
    for (const v of videoStates) {
      if (v.readyState < 3) {
        violations.push(`[K74-VIDEO] video "${v.src}" readyState=${v.readyState} (< 3)`);
      }
    }

    console.log(`[K74] violations=${violations.length} ${violations.join(' | ')}`);
    expect(violations).toEqual([]);
  });
});
