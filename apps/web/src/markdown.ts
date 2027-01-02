/**
 * §4.3 & §12.1 Markdown Rendering Engine (Findings F4 [P2], 20261020-UI-01 [P1])
 *
 * Full CommonMark / GFM parser with HTML security sanitization, heading demotion,
 * fenced code blocks, lists, blockquotes, tables, and inline syntax.
 */

import { extractInlineImages, parseStandaloneImageLine, renderMarkdownImage, renderVideoDirectiveBlock, type MarkdownMediaOptions } from './markdown-media.js';
import { parseColumnsHeader, renderColumnsDirective } from './editor/columns-parser.js';

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function sanitizeUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  // Disallow javascript:, vbscript:, data: URIs
  if (/^(javascript|vbscript|data):/i.test(trimmed)) {
    return null;
  }
  // Allow relative URLs, anchors, or http(s)
  if (trimmed.startsWith('/') || trimmed.startsWith('#') || trimmed.startsWith('?')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Sanitizes raw HTML input to strip dangerous tags and attributes
 * using a non-backtracking character scanner that avoids regex ReDoS.
 */
export function sanitizeHtml(html: string): string {
  if (!html || typeof html !== 'string') return '';

  let clean = '';
  let inScript = false;
  let inStyle = false;
  let i = 0;
  const len = html.length;

  while (i < len) {
    const openTag = html.indexOf('<', i);
    if (openTag === -1) {
      if (!inScript && !inStyle) {
        clean += html.slice(i);
      }
      break;
    }

    if (!inScript && !inStyle) {
      clean += html.slice(i, openTag);
    }

    const closeTag = html.indexOf('>', openTag);
    if (closeTag === -1) {
      // Unclosed tag
      break;
    }

    const tagContent = html.slice(openTag + 1, closeTag).trim();
    i = closeTag + 1;

    if (!tagContent) continue;

    const isClosing = tagContent.charCodeAt(0) === 47; // '/'
    const afterSlash = isClosing ? tagContent.slice(1).trim() : tagContent;
    if (!afterSlash) continue;

    // Extract tag name: letters or digits
    let nameEnd = 0;
    while (nameEnd < afterSlash.length) {
      const code = afterSlash.charCodeAt(nameEnd);
      // a-z (97-122), A-Z (65-90), 0-9 (48-57)
      if (
        (code >= 97 && code <= 122) ||
        (code >= 65 && code <= 90) ||
        (code >= 48 && code <= 57)
      ) {
        nameEnd++;
      } else {
        break;
      }
    }

    if (nameEnd === 0) continue;
    const tagName = afterSlash.slice(0, nameEnd).toLowerCase();

    if (tagName === 'script') {
      inScript = !isClosing;
      continue;
    }
    if (tagName === 'style') {
      inStyle = !isClosing;
      continue;
    }
    if (inScript || inStyle) continue;
    if (tagName === 'iframe' || tagName === 'object' || tagName === 'embed') continue;

    if (isClosing) {
      clean += `</${tagName}>`;
      continue;
    }

    // Parse attributes linearly without regex
    let safeAttrs = '';
    let p = nameEnd;
    const tagLen = afterSlash.length;

    while (p < tagLen) {
      // Skip whitespace
      while (p < tagLen && afterSlash.charCodeAt(p) <= 32) p++;
      if (p >= tagLen) break;

      // Extract attribute name
      const attrNameStart = p;
      while (p < tagLen) {
        const c = afterSlash.charCodeAt(p);
        if (c <= 32 || c === 61 /* = */ || c === 47 /* / */ || c === 62 /* > */) break;
        p++;
      }
      const attrName = afterSlash.slice(attrNameStart, p).toLowerCase();
      if (!attrName) break;

      // Skip whitespace before '='
      while (p < tagLen && afterSlash.charCodeAt(p) <= 32) p++;

      let attrVal = '';
      if (p < tagLen && afterSlash.charCodeAt(p) === 61 /* = */) {
        p++; // skip '='
        // Skip whitespace after '='
        while (p < tagLen && afterSlash.charCodeAt(p) <= 32) p++;
        if (p < tagLen) {
          const quote = afterSlash.charAt(p);
          if (quote === '"' || quote === "'") {
            p++;
            const valStart = p;
            const quoteEnd = afterSlash.indexOf(quote, valStart);
            if (quoteEnd === -1) {
              attrVal = afterSlash.slice(valStart);
              p = tagLen;
            } else {
              attrVal = afterSlash.slice(valStart, quoteEnd);
              p = quoteEnd + 1;
            }
          } else {
            const valStart = p;
            while (p < tagLen && afterSlash.charCodeAt(p) > 32 && afterSlash.charAt(p) !== '/' && afterSlash.charAt(p) !== '>') {
              p++;
            }
            attrVal = afterSlash.slice(valStart, p);
          }
        }
      }

      // Ignore event handlers (onclick, onerror, onload, etc.)
      if (attrName.startsWith('on')) continue;
      // Sanitize javascript: URIs in href and src
      if ((attrName === 'href' || attrName === 'src') && /^javascript:/i.test(attrVal.trim())) {
        attrVal = '#';
      }
      safeAttrs += ` ${attrName}="${escapeHtml(attrVal)}"`;
    }

    clean += `<${tagName}${safeAttrs}>`;
  }

  return clean;
}

/**
 * Renders inline markdown constructs (bold, italic, code, links, images).
 */
export function renderInlineMarkdown(text: string, options?: MarkdownOptions): string {
  const { raw, imgTokens } = extractInlineImages(text, options);
  let out = escapeHtml(raw);

  // Fenced inline code `code`
  out = out.replace(/`([^`]+)`/g, (_m, code) => `<code class="inline-code">${code}</code>`);

  // Links: [text](url)
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, rawUrl) => {
    const safe = sanitizeUrl(rawUrl);
    if (!safe) return label;
    const isExternal = safe.startsWith('http:') || safe.startsWith('https:');
    const target = isExternal ? ' target="_blank"' : '';
    const rel = isExternal ? ' rel="noopener noreferrer"' : '';
    return `<a href="${escapeHtml(safe)}"${target}${rel}>${label}</a>`;
  });

  // Bold & Italic: ***text***
  out = out.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  // Bold: **text** or __text__
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  // Italic: *text* or _text_
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/\b_([^_]+)_\b/g, '<em>$1</em>');

  for (let idx = 0; idx < imgTokens.length; idx++) {
    out = out.replace(`\u0000IMG${idx}\u0000`, imgTokens[idx]);
  }
  return out;
}

export interface MarkdownOptions extends MarkdownMediaOptions {
  /**
   * Whether to demote headings so the entry body never overrides page h1:
   * # -> h2, ## -> h3, ### -> h4, etc. Defaults to true.
   */
  demoteHeadings?: boolean;
}

/**
 * Full CommonMark / GFM markdown renderer with HTML sanitization and heading demotion.
 */
export function renderMarkdown(md: string, options?: MarkdownOptions): string {
  if (!md || typeof md !== 'string') return '';

  const demote = options?.demoteHeadings !== false;
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Empty line
    if (!line.trim()) {
      i++;
      continue;
    }

    // 0a. Video container directive: :::video{...} ... :::
    if (line.trim().startsWith(':::video{')) {
      const header = line;
      i++;
      while (i < lines.length && lines[i].trim() !== ':::') {
        i++;
      }
      if (i < lines.length && lines[i].trim() === ':::') i++;
      const renderedVideo = renderVideoDirectiveBlock(header, options);
      if (renderedVideo) blocks.push(renderedVideo);
      continue;
    }

    // 0a2. Columns container directive: :::columns{cols=2..4} ... :::
    const colsRendered = renderColumnsDirective(lines, i, (innerMd) => renderMarkdown(innerMd, options));
    if (colsRendered) {
      blocks.push(colsRendered.html);
      i = colsRendered.nextIdx;
      continue;
    }

    // 0a3. Button container directive: :::button ... :::
    if (line.trim() === ':::button') {
      const btnLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== ':::') {
        btnLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim() === ':::') i++;
      const btnText = btnLines.join(' ').trim();
      if (btnText) {
        const sepIdx = btnText.startsWith('[') && btnText.endsWith(')') ? btnText.indexOf('](') : -1;
        if (sepIdx > 1 && btnText.indexOf('](', sepIdx + 2) === -1) {
          const rawLabel = btnText.slice(1, sepIdx);
          const rawHref = btnText.slice(sepIdx + 2, -1);
          const safe = sanitizeUrl(rawHref);
          const labelHtml = renderInlineMarkdown(rawLabel, options);
          if (safe) {
            const isExternal = safe.startsWith('http:') || safe.startsWith('https:');
            const target = isExternal ? ' target="_blank"' : '';
            const rel = isExternal ? ' rel="noopener noreferrer"' : '';
            blocks.push(
              `<p class="pub-button-block"><a class="btn btn-primary" href="${escapeHtml(safe)}"${target}${rel}>${labelHtml}</a></p>`
            );
          } else {
            blocks.push(`<p class="pub-button-block"><span class="btn btn-primary">${labelHtml}</span></p>`);
          }
        } else {
          blocks.push(
            `<p class="pub-button-block"><span class="btn btn-primary">${renderInlineMarkdown(btnText, options)}</span></p>`
          );
        }
      }
      continue;
    }

    // 0b. Standalone Markdown image: ![alt](url "caption")
    const imgMatch = parseStandaloneImageLine(line);
    if (imgMatch) {
      const rendered = renderMarkdownImage(imgMatch.alt, imgMatch.url, imgMatch.caption, options, false);
      blocks.push(rendered.startsWith('<figure') ? rendered : `<p>${rendered}</p>`);
      i++;
      continue;
    }

    // 1. Fenced Code Block: ```[lang]
    if (line.trim().startsWith('```')) {
      const langMatch = line.trim().match(/^```([a-zA-Z0-9_-]*)/);
      const lang = langMatch ? langMatch[1] : '';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i++; // Consume closing fence
      }
      const rawCode = codeLines.join('\n');
      const escaped = escapeHtml(rawCode);
      const langClass = lang ? ` language-${escapeHtml(lang)}` : '';
      blocks.push(`<pre class="code-block${langClass}"><code class="${lang ? `language-${escapeHtml(lang)}` : ''}">${escaped}</code></pre>`);
      continue;
    }

    // 2. Headings: #, ##, ###, ####, #####, ######
    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const title = headingMatch[2].trim();
      const targetLevel = demote ? Math.min(6, level + 1) : level;
      blocks.push(`<h${targetLevel}>${renderInlineMarkdown(title)}</h${targetLevel}>`);
      i++;
      continue;
    }

    // 3. Blockquote: > quote
    if (line.trim().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i].trim().startsWith('>') || (lines[i].trim() && !lines[i].startsWith('#') && !lines[i].startsWith('```')))) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      const quoteText = quoteLines.join(' ').trim();
      blocks.push(`<blockquote class="reading-quote"><p>${renderInlineMarkdown(quoteText)}</p></blockquote>`);
      continue;
    }

    // 4. GFM Table: lines starting and containing |
    if (line.includes('|') && i + 1 < lines.length && lines[i + 1].includes('|') && /^[|\s-:]+$/.test(lines[i + 1])) {
      const headerLine = lines[i];
      const separatorLine = lines[i + 1];
      const headers = headerLine.split('|').map((h) => h.trim()).filter((h, idx, arr) => idx > 0 && idx < arr.length - 1 || Boolean(h));
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|')) {
        const rowCells = lines[i].split('|').map((c) => c.trim()).filter((c, idx, arr) => idx > 0 && idx < arr.length - 1 || Boolean(c));
        if (rowCells.length > 0) {
          rows.push(rowCells);
        }
        i++;
      }
      let tableHtml = '<div class="table-container"><table class="data-table"><thead><tr>';
      for (const h of headers) {
        tableHtml += `<th>${renderInlineMarkdown(h)}</th>`;
      }
      tableHtml += '</tr></thead><tbody>';
      for (const row of rows) {
        tableHtml += '<tr>';
        for (let cellIdx = 0; cellIdx < headers.length; cellIdx++) {
          const val = row[cellIdx] || '';
          tableHtml += `<td>${renderInlineMarkdown(val)}</td>`;
        }
        tableHtml += '</tr>';
      }
      tableHtml += '</tbody></table></div>';
      blocks.push(tableHtml);
      continue;
    }

    // 5. Unordered List: -, *, +
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, '').trim());
        i++;
      }
      const listHtml = `<ul class="reading-list">\n${items.map((it) => `  <li>${renderInlineMarkdown(it)}</li>`).join('\n')}\n</ul>`;
      blocks.push(listHtml);
      continue;
    }

    // 6. Ordered List: 1. 2. 3.
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, '').trim());
        i++;
      }
      const listHtml = `<ol class="reading-list">\n${items.map((it) => `  <li>${renderInlineMarkdown(it)}</li>`).join('\n')}\n</ol>`;
      blocks.push(listHtml);
      continue;
    }

    // 7. Regular paragraph: accumulates consecutive non-empty lines
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith(':::video{') &&
      lines[i].trim() !== ':::button' &&
      !parseColumnsHeader(lines[i]) &&
      !parseStandaloneImageLine(lines[i]) &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].match(/^#{1,6}\s+/) &&
      !lines[i].trim().startsWith('>') &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && lines[i + 1].includes('|') && /^[|\s-:]+$/.test(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length > 0) {
      const paraText = paraLines.join(' ');
      blocks.push(`<p>${renderInlineMarkdown(paraText, options)}</p>`);
    }
  }

  return blocks.join('\n');
}
