/**
 * Shared ThemeToggle icon button primitive in @living-portfolio/ui-core (WP-19.1a / V49, Round 10 F8).
 * Uses the reference half-filled circle icon, aria-label, aria-pressed, and menu text label
 * ("Dark theme" / "Light theme") across header, menu, and footer toggles.
 */

export const THEME_TOGGLE_HALF_CIRCLE_SVG =
  '<svg class="lp-core-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8"/><path class="fill" d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/></svg>';

export const THEME_TOGGLE_SUN_SVG = THEME_TOGGLE_HALF_CIRCLE_SVG;

export const THEME_TOGGLE_MOON_SVG = THEME_TOGGLE_HALF_CIRCLE_SVG;

export interface ThemeToggleProps {
  id?: string;
  initialTheme?: 'light' | 'dark';
  className?: string;
  showMenuLabel?: boolean;
}

export function renderThemeToggle(props: ThemeToggleProps = {}): string {
  const id = props.id ?? 'theme-toggle';
  const isDark = props.initialTheme === 'dark';
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
  const menuText = isDark ? 'Light theme' : 'Dark theme';
  const cls = ['lp-core-theme-toggle', props.className].filter(Boolean).join(' ');
  const labelSpan = props.showMenuLabel ? `<span class="pub-theme-label">${menuText}</span>` : '';
  return `<button type="button" id="${id}" class="${cls}" data-c="ThemeToggle" data-theme-toggle="true" aria-label="${label}" title="${label}" aria-pressed="${isDark ? 'true' : 'false'}">${THEME_TOGGLE_HALF_CIRCLE_SVG}${labelSpan}</button>`;
}

export const THEME_TOGGLE_CLIENT_SCRIPT = `
(function() {
  var btns = Array.prototype.slice.call(document.querySelectorAll('[data-theme-toggle]'));
  function getStoredTheme() {
    try {
      var saved = localStorage.getItem('strata-theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (_) {}
    return null;
  }
  function getSystemTheme() {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    } catch (_) {}
    return 'light';
  }
  function updateThemeUI(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var isDark = theme === 'dark';
    var label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
    var menuText = isDark ? 'Light theme' : 'Dark theme';
    btns.forEach(function(btn) {
      btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
      var lblEl = btn.querySelector('.pub-theme-label');
      if (lblEl) lblEl.textContent = menuText;
    });
  }
  var currentTheme = getStoredTheme() || getSystemTheme();
  updateThemeUI(currentTheme);
  if (typeof MutationObserver === 'function') {
    new MutationObserver(function() {
      var attr = document.documentElement.getAttribute('data-theme');
      if (attr === 'dark' || attr === 'light') {
        if (attr !== currentTheme) {
          currentTheme = attr;
          updateThemeUI(currentTheme);
        }
      }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  btns.forEach(function(btn) {
    btn.addEventListener('click', function() {
      currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
      updateThemeUI(currentTheme);
      try { localStorage.setItem('strata-theme', currentTheme); } catch (_) {}
    });
  });
})();
`;
