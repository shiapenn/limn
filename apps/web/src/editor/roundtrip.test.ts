import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  getRegisteredBlocks,
  validateBlockRegistry,
} from './block-registry.js';
import {
  markdownToTiptapDoc,
  normalizeMarkdown,
  tiptapDocToMarkdown,
} from './markdown-bridge.js';
import { renderMarkdown } from '../markdown.js';

describe('D-LAYOUT #9 block registry and Markdown round-trip gate', () => {
  it('ensures every registered block has a publicRenderer and exportRule', () => {
    const blocks = getRegisteredBlocks();
    expect(blocks.length).toBeGreaterThanOrEqual(11);
    const check = validateBlockRegistry();
    expect(check.errors).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it('round-trips every fixture (headings, lists, quotes, callouts, code, tables, divider, button, and :::columns directives) 100% losslessly', () => {
    const fixtures = [
      '# Heading 1\n\n## Heading 2\n\n### Heading 3',
      'Paragraph with **bold**, *italic*, `inline code`, and [a link](https://example.com).',
      '- First item\n- Second item\n- Third item',
      '1. Step one\n2. Step two\n3. Step three',
      '> A thoughtful blockquote with *emphasis*.',
      '> [!NOTE]\n> Callout body preserved.',
      '```ts\nconst x = 1;\nconsole.log(x);\n```',
      '| Column A | Column B |\n| --- | --- |\n| 1 | 2 |',
      'Before divider\n\n---\n\nAfter divider',
      ':::button\nClick here\n:::',
      ':::button\n[Read the docs](https://example.com/docs)\n:::',
      ':::button\n[**Book a demo**](/book)\n:::',
      ':::columns{cols=2}\n:::column\nLeft column text.\n:::\n:::column\nRight column text.\n:::\n:::',
    ];

    for (const md of fixtures) {
      const doc = markdownToTiptapDoc(md);
      const out = tiptapDocToMarkdown(doc);
      expect(out).toBe(normalizeMarkdown(md));
    }
  });

  it('parses :::button into buttonBlock node and renders public HTML safely', () => {
    const linkedMd = ':::button\n[Visit site](https://example.com/launch)\n:::';
    const doc = markdownToTiptapDoc(linkedMd);
    expect(doc.content?.[0]?.type).toBe('buttonBlock');
    expect(doc.content?.[0]?.content?.[0]).toEqual({
      type: 'text',
      text: 'Visit site',
      marks: [{ type: 'link', attrs: { href: 'https://example.com/launch' } }],
    });

    const publicLinked = renderMarkdown(linkedMd);
    expect(publicLinked).toContain('class="pub-button-block"');
    expect(publicLinked).toContain('<a class="btn btn-primary" href="https://example.com/launch" target="_blank" rel="noopener noreferrer">Visit site</a>');

    const publicPlain = renderMarkdown(':::button\nComing soon\n:::');
    expect(publicPlain).toContain('<span class="btn btn-primary">Coming soon</span>');

    const publicUnsafe = renderMarkdown(':::button\n[Evil](javascript:alert(1))\n:::');
    expect(publicUnsafe).not.toContain('javascript:');
    expect(publicUnsafe).toContain('<span class="btn btn-primary">Evil</span>');
  });

  it('round-trips every seeded entry body_md from packages/db/src/seed.ts 100% identically', () => {
    const seedPath = resolve(process.cwd(), '../../packages/db/src/seed.ts');
    const seedSrc = readFileSync(seedPath, 'utf8');
    const bodyMatches = [...seedSrc.matchAll(/body_md:\s*`([\s\S]*?)`/g)];
    expect(bodyMatches.length).toBeGreaterThan(0);

    for (const match of bodyMatches) {
      const rawBody = match[1];
      const doc = markdownToTiptapDoc(rawBody);
      const roundTripped = tiptapDocToMarkdown(doc);
      expect(roundTripped).toBe(normalizeMarkdown(rawBody));
    }
  });
});
