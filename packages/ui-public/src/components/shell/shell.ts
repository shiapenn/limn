export interface PublicCardOptions {
  title: string;
  bodyHtml: string;
  className?: string;
}

export function renderPublicCard(opts: PublicCardOptions): string {
  const cls = opts.className ? `pub-card ${opts.className}` : 'pub-card';
  return `<article class="${cls}" data-pub="Card"><h3>${opts.title}</h3>${opts.bodyHtml}</article>`;
}

/**
 * Tiny ResizeObserver fit-text utility for the public footer owner signature (WP-19.1c V103).
 * - Progressive enhancement over CSS clamp fallback; zero layout shift.
 * - Uses a dynamic <style id="pub-footer-fit-style"> rule (zero inline style= attributes).
 * - Normal names fit on one line spanning >= 95% of the container width at 320/1280/1920.
 * - Long names (e.g. 40 chars) wrap cleanly to at most 2 lines with zero horizontal overflow.
 */
export const FOOTER_FIT_TEXT_SCRIPT = `
(function() {
  var el = document.querySelector('.pub-footer-monument');
  if (!el) return;
  function setRule(px, ws) {
    var st = document.getElementById('pub-footer-fit-style');
    if (!st) {
      st = document.createElement('style');
      st.id = 'pub-footer-fit-style';
      document.head.appendChild(st);
    }
    st.textContent = px ? '.pub-footer-monument{font-size:' + px + 'px;white-space:' + ws + ';}' : '';
  }
  function lineCount(px) {
    var lh = parseFloat(getComputedStyle(el).lineHeight) || px * 1.05;
    return Math.round(el.getBoundingClientRect().height / lh);
  }
  function fit() {
    var inner = el.querySelector('.pub-footer-monument-text') || el;
    var boxW = el.clientWidth;
    if (!boxW || boxW < 40) return;
    var text = (inner.textContent || '').trim();
    if (!text) return;
    setRule(100, 'nowrap');
    var measured = inner.getBoundingClientRect().width;
    if (!measured || measured <= 0) { setRule(0, 'normal'); return; }
    var onePx = (boxW / measured) * 98.5;
    if (text.length <= 26 && onePx >= 22) {
      var px = Math.max(16, Math.min(240, Math.floor(onePx * 10) / 10));
      setRule(px, 'normal');
      while ((el.scrollWidth > boxW + 1 || lineCount(px) > 1) && px > 14) {
        px = Math.round((px - 0.5) * 10) / 10;
        setRule(px, 'normal');
      }
      return;
    }
    var lo = 12, hi = Math.min(180, Math.max(20, Math.floor(onePx * 2.1))), best = lo;
    for (var i = 0; i < 12; i++) {
      var mid = Math.round(((lo + hi) / 2) * 10) / 10;
      setRule(mid, 'normal');
      if (lineCount(mid) <= 2 && el.scrollWidth <= boxW + 1) { best = mid; lo = mid + 0.5; }
      else hi = mid - 0.5;
    }
    setRule(best, 'normal');
  }
  fit();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(el);
  else window.addEventListener('resize', fit);
  if (typeof MutationObserver !== 'undefined') new MutationObserver(fit).observe(el, { characterData: true, childList: true, subtree: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
})();
`;
