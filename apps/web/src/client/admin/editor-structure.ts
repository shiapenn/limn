import { apiRequest } from './api-request.js';
import { escapeHtml, type EditorContext } from './editor-context.js';

export interface EditorStructureController {
  loadStructureData: () => Promise<void>;
}

export function initEditorStructure(ctx: EditorContext): EditorStructureController {
  document.getElementById('ref-btn-open-claim')?.addEventListener('click', () => {
    document.getElementById('ref-claim-form-wrap')?.classList.remove('lp-is-hidden');
    document.getElementById('ref-claim-input')?.focus();
  });
  document.getElementById('ref-btn-cancel-claim')?.addEventListener('click', () => {
    document.getElementById('ref-claim-form-wrap')?.classList.add('lp-is-hidden');
  });
  document.getElementById('ref-btn-open-evidence')?.addEventListener('click', () => {
    document.getElementById('ref-evidence-form-wrap')?.classList.remove('lp-is-hidden');
    document.getElementById('ref-evidence-title')?.focus();
  });
  document.getElementById('ref-btn-cancel-evidence')?.addEventListener('click', () => {
    document.getElementById('ref-evidence-form-wrap')?.classList.add('lp-is-hidden');
  });

  // Full Structure restoration (D-EDITOR-4)
  let cachedRevId = '';

  const updateStructureLevel = (facetCount: number, claimCount: number, evidenceCount: number) => {
    const levelEl = document.getElementById('ref-structure-level');
    const nextEl = document.getElementById('ref-structure-next-step');
    const levels = ['Captured', 'Tagged', 'Claimed', 'Grounded'] as const;
    const idx = evidenceCount > 0 ? 3 : claimCount > 0 ? 2 : facetCount > 0 ? 1 : 0;
    if (levelEl) {
      levelEl.setAttribute('data-current-level', levels[idx]);
      const segs = Array.from(levelEl.querySelectorAll('.lp-level-segment'));
      segs.forEach((seg, i) => {
        seg.classList.toggle('is-done', i <= idx);
        seg.classList.toggle('is-upcoming', i > idx);
        seg.classList.toggle('is-current', i === idx);
      });
    }
    if (nextEl) {
      const msg =
        idx === 0
          ? 'Add a tag to reach Tagged.'
          : idx === 1
            ? 'Add a claim to reach Claimed.'
            : idx === 2
              ? 'Attach evidence to reach Grounded.'
              : 'All structure levels complete.';
      const targetId =
        idx === 0
          ? 'ref-facet-value'
          : idx === 1
            ? 'ref-btn-open-claim'
            : idx === 2
              ? 'ref-btn-open-evidence'
              : '';
      nextEl.setAttribute('data-next-target', targetId);
      const span = nextEl.querySelector('span');
      if (span) span.textContent = msg;
      else nextEl.textContent = msg;
    }
  };

  document.getElementById('ref-structure-next-step')?.addEventListener('click', (e) => {
    const btn = e.currentTarget as HTMLElement | null;
    const targetId = btn?.getAttribute('data-next-target');
    if (!targetId) return;
    const target = document.getElementById(targetId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.focus();
    }
  });

  const esc = escapeHtml;

  const renderStructureLists = (
    facets: any[],
    claims: any[],
    evidence: any[],
    spans: any[],
    bodyText = ''
  ) => {
    const visibleFacets = facets.filter((f) => f?.status !== 'rejected');
    const byId = (id: string) => document.getElementById(id);
    const fEl = byId('ref-facets-list');
    if (fEl) {
      fEl.innerHTML = visibleFacets
        .map((f) => {
          const cat = f.key || f.facet_type || 'topic';
          const val = f.value ?? f.facet_value ?? '';
          const id = f.id ?? '';
          return `<span class="lp-tag" data-c="Tag" data-facet-id="${esc(id)}"><span class="lp-tag-label">${esc(cat)}: ${esc(val)}</span><button type="button" class="lp-tag-remove" data-remove-action="facet" data-remove-value="${esc(id)}" aria-label="Remove ${esc(val)}"><svg class="lp-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></span>`;
        })
        .join('');
    }
    const cEl = byId('ref-claims-list');
    if (cEl) {
      cEl.classList.toggle('lp-is-empty', claims.length === 0);
      cEl.closest('.lp-subsection')?.classList.toggle('lp-gap-related', claims.length === 0);
      cEl.innerHTML = claims.length
        ? claims
            .map((c) => {
              const rawStatus = String(c.status || 'accepted');
              const stLabel = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1);
              const tone = rawStatus === 'accepted' ? 'ok' : 'neutral';
              return `<div class="lp-item" data-c="Item"><div class="lp-item-title"><span>${esc(c.text ?? c.claim_text)}</span></div><div class="lp-item-status"><span data-c="StatusLabel" class="lp-status-indicator"><span class="lp-status-dot lp-status-dot-${tone}" aria-hidden="true"></span><span class="lp-status-label">${esc(stLabel)}</span></span></div></div>`;
            })
            .join('')
        : '';
    }
    const eEl = byId('ref-evidence-list');
    if (eEl) {
      eEl.classList.toggle('lp-is-empty', evidence.length === 0);
      eEl.closest('.lp-subsection')?.classList.toggle('lp-gap-related', evidence.length === 0);
      eEl.innerHTML = evidence.length
        ? evidence
            .map(
              (ev) =>
                `<div class="lp-item" data-c="Item"><div class="lp-item-title"><span>${esc(ev.verification?.title ?? ev.title ?? ev.url ?? 'Evidence')}</span></div><div class="lp-item-status"><span data-c="StatusLabel" class="lp-status-indicator"><span class="lp-status-dot lp-status-dot-ok" aria-hidden="true"></span><span class="lp-status-label">${esc(ev.kind || 'url')}</span></span></div>${ev.url ? `<div class="lp-item-subtitle">${esc(ev.url)}</div>` : ''}</div>`
            )
            .join('')
        : '';
    }
    const sEl = byId('ref-spans-list');
    if (sEl) {
      const formatRoleLabel = (raw: string) => {
        const clean = (raw || 'context').replace(/[-_]+/g, ' ').trim();
        return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : 'Context';
      };
      const statusMeta = (rawStatus: string) => {
        const st = rawStatus || 'suggested';
        if (st === 'accepted') return { st: 'accepted', label: 'Accepted', tone: 'ok' };
        if (st === 'rejected') return { st: 'rejected', label: 'Ignored', tone: 'muted' };
        return { st: 'suggested', label: 'Suggested', tone: 'neutral' };
      };
      const extractCleanPassage = (sp: any, body: string): string => {
        const start = Number(sp.start_off ?? sp.start_offset ?? sp.start ?? 0);
        const end = Number(sp.end_off ?? sp.end_offset ?? sp.end ?? 0);
        let raw = String(sp.text || sp.text_exact || (end > start && body ? body.slice(start, end) : ''));
        if (!raw && body) raw = body;
        const bodyOnly = raw.replace(/^#{1,6}\s+.*$/gm, '').trim();
        const paras = (bodyOnly || raw).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
        const nonHeading = paras.find((p) => !/^#{1,6}\s/.test(p)) ?? paras[0] ?? '';
        return nonHeading
          .replace(/^#{1,6}\s+/gm, '')
          .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
          .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
          .replace(/[*_`~>#]/g, '')
          .replace(/^\s*[-+]\s+/gm, '')
          .replace(/\s+/g, ' ')
          .trim();
      };
      const renderSpanActionsHtml = (spanId: string, roleRaw: string, status: string) => {
        if (status === 'accepted') {
          return `<div data-c="ActionBar" data-level="item" data-rel="actions" class="lp-action-bar lp-action-bar-item"><button type="button" data-c="Button" class="lp-btn lp-btn-secondary lp-btn-md" data-span-action="undo" data-span-id="${esc(spanId)}" data-span-role="${esc(roleRaw)}"><span>Undo</span></button></div>`;
        }
        if (status === 'rejected') {
          return `<div data-c="ActionBar" data-level="item" data-rel="actions" class="lp-action-bar lp-action-bar-item"><button type="button" data-c="Button" class="lp-btn lp-btn-secondary lp-btn-md" data-span-action="restore" data-span-id="${esc(spanId)}" data-span-role="${esc(roleRaw)}"><span>Restore</span></button></div>`;
        }
        return `<div data-c="ActionBar" data-level="item" data-rel="actions" class="lp-action-bar lp-action-bar-item"><button type="button" data-c="Button" class="lp-btn lp-btn-secondary lp-btn-md" data-span-action="accept" data-span-id="${esc(spanId)}" data-span-role="${esc(roleRaw)}"><span>Accept</span></button><button type="button" data-c="Button" class="lp-btn lp-btn-text lp-btn-md" data-span-action="reject" data-span-id="${esc(spanId)}" data-span-role="${esc(roleRaw)}"><span>Ignore</span></button></div>`;
      };
      sEl.innerHTML = spans.length
        ? spans
            .map((sp) => {
              const roleRaw = sp.suggested_role || sp.role || 'context';
              const roleLabel = formatRoleLabel(roleRaw);
              const passage = extractCleanPassage(sp, bodyText);
              const meta = statusMeta(sp.status);
              return `<div class="lp-item lp-item-has-actions" data-c="Item" data-span-id="${esc(sp.id)}" data-span-status="${esc(meta.st)}"><div class="lp-item-content"><div class="lp-item-title"><span>${esc(roleLabel)}</span></div><div class="lp-item-status"><span data-c="StatusLabel" class="lp-status-indicator"><span class="lp-status-dot lp-status-dot-${meta.tone}" aria-hidden="true"></span><span class="lp-status-label">${esc(meta.label)}</span></span></div>${passage ? `<div class="lp-item-body lp-line-clamp-3" data-rel="itembody" title="${esc(passage)}">${esc(passage)}</div>` : ''}</div><div class="lp-item-actions" data-rel="actions">${renderSpanActionsHtml(String(sp.id), roleRaw, meta.st)}</div></div>`;
            })
            .join('')
        : '<p class="lp-field-help">Save entry to detect suggested span roles.</p>';
    }
    updateStructureLevel(visibleFacets.length, claims.length, evidence.length);
  };

  async function loadStructureData(): Promise<void> {
    if (ctx.isFixtureMode || !ctx.activeEntryId || ctx.activeEntryId === 'new') return;
    const [entryRes, facetsRes, claimsRes, evRes] = await Promise.all([
      apiRequest<any>(`/api/entries/${encodeURIComponent(ctx.activeEntryId)}`),
      apiRequest<{ facets?: any[] }>(`/api/structure/entries/${encodeURIComponent(ctx.activeEntryId)}/facets`),
      apiRequest<{ claims?: any[] }>(`/api/structure/entries/${encodeURIComponent(ctx.activeEntryId)}/claims`),
      apiRequest<{ evidence?: any[] }>(`/api/structure/entries/${encodeURIComponent(ctx.activeEntryId)}/evidence`),
    ]);
    const revId =
      entryRes.data?.currentRevision?.id ??
      entryRes.data?.revisions?.[0]?.id ??
      '';
    cachedRevId = revId;
    const bodyText =
      entryRes.data?.currentRevision?.body_md ??
      entryRes.data?.revisions?.[0]?.body_md ??
      (document.getElementById('ref-body') as HTMLTextAreaElement | null)?.value ??
      '';
    let spans: any[] = [];
    if (revId) {
      const spansRes = await apiRequest<{ spans?: any[] }>(`/api/structure/revisions/${encodeURIComponent(revId)}/spans`);
      spans = spansRes.data?.spans ?? [];
    }
    const facets = facetsRes.data?.facets ?? [];
    const claims = claimsRes.data?.claims ?? [];
    const evidence = evRes.data?.evidence ?? [];
    renderStructureLists(facets, claims, evidence, spans, bodyText);
  }

  document.getElementById('ref-facets-list')?.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLElement>('button[data-remove-action="facet"]');
    if (!btn) return;
    const id = btn.getAttribute('data-remove-value') ?? '';
    if (!id) return;
    const res = await apiRequest(`/api/structure/facets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'rejected' }),
    });
    if (res.ok) {
      btn.closest('.lp-tag')?.remove();
      const remaining = document.querySelectorAll('#ref-facets-list .lp-tag').length;
      const claimsCount = document.querySelectorAll('#ref-claims-list .lp-item').length;
      const evCount = document.querySelectorAll('#ref-evidence-list .lp-item').length;
      updateStructureLevel(remaining, claimsCount, evCount);
    }
  });

  document.getElementById('ref-btn-add-facet')?.addEventListener('click', async () => {
    const typeEl = document.getElementById('ref-facet-type') as HTMLSelectElement | null;
    const valEl = document.getElementById('ref-facet-value') as HTMLInputElement | null;
    const value = valEl?.value.trim() ?? '';
    if (!value || !ctx.activeEntryId || ctx.activeEntryId === 'new') return;
    const res = await apiRequest('/api/structure/facets', {
      method: 'POST',
      body: JSON.stringify({
        entry_id: ctx.activeEntryId,
        key: typeEl?.value || 'topic',
        value,
        source: 'owner',
        status: 'confirmed',
      }),
    });
    if (res.ok) {
      if (valEl) valEl.value = '';
      await loadStructureData();
    }
  });

  document.getElementById('ref-btn-add-claim')?.addEventListener('click', async () => {
    const claimEl = document.getElementById('ref-claim-input') as HTMLInputElement | null;
    const text = claimEl?.value.trim() ?? '';
    if (!text || !cachedRevId) return;
    const res = await apiRequest('/api/structure/claims', {
      method: 'POST',
      body: JSON.stringify({
        revision_id: cachedRevId,
        text,
        kind: 'fact',
        source: 'owner',
        status: 'accepted',
      }),
    });
    if (res.ok) {
      if (claimEl) claimEl.value = '';
      await loadStructureData();
    }
  });

  document.getElementById('ref-btn-add-evidence')?.addEventListener('click', async () => {
    const titleEl = document.getElementById('ref-evidence-title') as HTMLInputElement | null;
    const urlEl = document.getElementById('ref-evidence-url') as HTMLInputElement | null;
    const title = titleEl?.value.trim() ?? '';
    const url = urlEl?.value.trim() ?? '';
    if ((!title && !url) || !ctx.activeEntryId || ctx.activeEntryId === 'new') return;
    const res = await apiRequest('/api/structure/evidence', {
      method: 'POST',
      body: JSON.stringify({
        entry_id: ctx.activeEntryId,
        url: url || undefined,
        kind: 'url',
        verification: title ? { title } : undefined,
      }),
    });
    if (res.ok) {
      if (titleEl) titleEl.value = '';
      if (urlEl) urlEl.value = '';
      await loadStructureData();
    }
  });

  document.getElementById('ref-spans-list')?.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLElement>('button[data-span-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-span-action');
    const span_id = btn.getAttribute('data-span-id') ?? '';
    const role = btn.getAttribute('data-span-role') ?? 'context';
    if (!span_id) return;
    const row = btn.closest('.lp-item[data-span-id]');
    const nextStatus = action === 'accept' ? 'accepted' : action === 'reject' ? 'rejected' : 'suggested';
    const res = await apiRequest('/api/structure/annotations', {
      method: 'POST',
      body: JSON.stringify({ span_id, role, status: nextStatus }),
    });
    if (res.ok && row) {
      row.setAttribute('data-span-status', nextStatus);
      const tone = nextStatus === 'accepted' ? 'ok' : nextStatus === 'rejected' ? 'muted' : 'neutral';
      const label = nextStatus === 'accepted' ? 'Accepted' : nextStatus === 'rejected' ? 'Ignored' : 'Suggested';
      const dotEl = row.querySelector('.lp-item-status .lp-status-dot');
      if (dotEl) dotEl.className = `lp-status-dot lp-status-dot-${tone}`;
      const labelEl = row.querySelector('.lp-item-status .lp-status-label');
      if (labelEl) labelEl.textContent = label;
      const actionsEl = row.querySelector('.lp-item-actions');
      if (actionsEl) {
        if (nextStatus === 'accepted') {
          actionsEl.innerHTML = `<div data-c="ActionBar" data-level="item" data-rel="actions" class="lp-action-bar lp-action-bar-item"><button type="button" data-c="Button" class="lp-btn lp-btn-secondary lp-btn-md" data-span-action="undo" data-span-id="${esc(span_id)}" data-span-role="${esc(role)}"><span>Undo</span></button></div>`;
        } else if (nextStatus === 'rejected') {
          actionsEl.innerHTML = `<div data-c="ActionBar" data-level="item" data-rel="actions" class="lp-action-bar lp-action-bar-item"><button type="button" data-c="Button" class="lp-btn lp-btn-secondary lp-btn-md" data-span-action="restore" data-span-id="${esc(span_id)}" data-span-role="${esc(role)}"><span>Restore</span></button></div>`;
        } else {
          actionsEl.innerHTML = `<div data-c="ActionBar" data-level="item" data-rel="actions" class="lp-action-bar lp-action-bar-item"><button type="button" data-c="Button" class="lp-btn lp-btn-secondary lp-btn-md" data-span-action="accept" data-span-id="${esc(span_id)}" data-span-role="${esc(role)}"><span>Accept</span></button><button type="button" data-c="Button" class="lp-btn lp-btn-text lp-btn-md" data-span-action="reject" data-span-id="${esc(span_id)}" data-span-role="${esc(role)}"><span>Ignore</span></button></div>`;
        }
      }
    }
  });

  return { loadStructureData };
}
