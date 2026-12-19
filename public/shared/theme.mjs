// Panel theme: 'system' follows the Windows light/dark app mode (prefers-color-scheme in WebView2).
export const THEMES = ['system', 'light', 'dark'];

const darkQuery = () =>
  typeof globalThis.matchMedia === 'function'
    ? globalThis.matchMedia('(prefers-color-scheme: dark)')
    : null;

/** 'light' or 'dark' for a stored theme; 'system' asks the operating system (light where unknown). */
export function effectiveTheme(theme, systemDark = darkQuery()?.matches ?? false) {
  if (theme === 'light' || theme === 'dark') return theme;
  return systemDark ? 'dark' : 'light';
}

/** Calls `onChange` when Windows switches between light and dark mode; returns an unsubscribe function. */
export function watchSystemTheme(onChange) {
  const query = darkQuery();
  if (!query?.addEventListener) return () => {};
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
