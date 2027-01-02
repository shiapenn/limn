import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import {
  ADMIN_BASE_CSS,
  ADMIN_CSS_HASH,
  ADMIN_EDITOR_CSS,
  ADMIN_EDITOR_CSS_HASH,
  BUTTON_GALLERY_ENTRY,
} from './index.js';

const ROUTES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../src/routes');

describe('@limn/ui-admin (D-M1 admin language pack)', () => {
  it('compiles admin CSS in cascade layers with zero pub- leakage', () => {
    expect(ADMIN_BASE_CSS).toContain('@layer reset, tokens, base, primitives, components, patterns, templates, pages, utilities, user-theme;');
    expect(ADMIN_BASE_CSS).toContain('--lp-color-surface-l0');
    expect(ADMIN_BASE_CSS).not.toMatch(/--pub-|\bpub-[a-z]/);
    expect(ADMIN_CSS_HASH).toMatch(/^[0-9a-f]{10}$/);
  });

  it('consolidates editor CSS into a single tokenized routes/editor.css bundle cleanly separated from ADMIN_BASE_CSS', () => {
    expect(existsSync(resolve(ROUTES_DIR, 'editor.css'))).toBe(true);
    for (const retired of [
      'editor-reference.css',
      'editor-c3.css',
      'editor-fullscreen.css',
      'editor-c3-fixes.css',
      'editor-dfinal.css',
    ]) {
      expect(existsSync(resolve(ROUTES_DIR, retired))).toBe(false);
    }

    expect(ADMIN_EDITOR_CSS_HASH).toMatch(/^[0-9a-f]{10}$/);
    expect(ADMIN_EDITOR_CSS).not.toMatch(/--pub-|\bpub-[a-z]/);
    expect(ADMIN_EDITOR_CSS).toContain('.lp-editor-header-row');
    expect(ADMIN_EDITOR_CSS).toContain('.lp-editor-title-input');
    expect(ADMIN_EDITOR_CSS).toContain('.lp-format-bar');
    expect(ADMIN_EDITOR_CSS).toContain('.lp-editor-drawer');
    expect(ADMIN_EDITOR_CSS).toContain('.lp-history-card');
    expect(ADMIN_EDITOR_CSS).toContain('.lp-editor-columns');
    expect(ADMIN_EDITOR_CSS).toContain('#ref-claims-list.lp-is-empty');

    // Editor-only rules are kept out of ADMIN_BASE_CSS while shared admin shell/setup rules remain
    expect(ADMIN_BASE_CSS).not.toContain('.lp-editor-fullscreen');
    expect(ADMIN_BASE_CSS).not.toContain('.lp-format-bar');
    expect(ADMIN_BASE_CSS).not.toContain('#ref-claims-list.lp-is-empty');
    expect(ADMIN_BASE_CSS).toContain('.lp-admin-body');
    expect(ADMIN_BASE_CSS).toContain('.lp-menu-popover-float');
    expect(ADMIN_BASE_CSS).toContain('.lp-wizard-panel');
    expect(ADMIN_BASE_CSS).toContain('.lp-status-line-ok');
  });

  it('exports co-located gallery metadata', () => {
    expect(BUTTON_GALLERY_ENTRY.name).toBe('Button');
    expect(BUTTON_GALLERY_ENTRY.pack).toBe('admin');
  });
});
