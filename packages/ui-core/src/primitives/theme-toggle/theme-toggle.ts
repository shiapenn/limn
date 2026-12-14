/**
 * Shared ThemeToggle icon button primitive in @limn/ui-core (WP-19.1a / V49).
 * Identical 44px hit target, Lucide sun/moon icon swap, aria-label, and aria-pressed
 * across both Admin and Public shells.
 */

export const THEME_TOGGLE_SUN_SVG =
  '<svg class="lp-core-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';

export const THEME_TOGGLE_MOON_SVG =
  '<svg class="lp-core-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';

export interface ThemeToggleProps {
  id?: string;
  initialTheme?: 'light' | 'dark';
  className?: string;
}

export function renderThemeToggle(props: ThemeToggleProps = {}): string {
  const id = props.id ?? 'theme-toggle';
  const isDark = props.initialTheme === 'dark';
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
  const iconSvg = isDark ? THEME_TOGGLE_SUN_SVG : THEME_TOGGLE_MOON_SVG;
  const cls = ['lp-core-theme-toggle', props.className].filter(Boolean).join(' ');
  return `<button type="button" id="${id}" class="${cls}" data-c="ThemeToggle" data-theme-toggle="true" aria-label="${label}" title="${label}" aria-pressed="${isDark ? 'true' : 'false'}">${iconSvg}</button>`;
}

export const THEME_TOGGLE_CLIENT_SCRIPT = `
(function() {
  var SUN_SVG = ${JSON.stringify(THEME_TOGGLE_SUN_SVG)};
  var MOON_SVG = ${JSON.stringify(THEME_TOGGLE_MOON_SVG)};
  var btn = document.getElementById('theme-toggle');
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
    if (btn) {
      var isDark = theme === 'dark';
      var label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
      btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
      btn.innerHTML = isDark ? SUN_SVG : MOON_SVG;
    }
  }
  var currentTheme = getStoredTheme() || getSystemTheme();
  updateThemeUI(currentTheme);
  if (btn) {
    btn.addEventListener('click', function() {
      currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
      updateThemeUI(currentTheme);
      try { localStorage.setItem('strata-theme', currentTheme); } catch (_) {}
    });
  }
})();
`;
