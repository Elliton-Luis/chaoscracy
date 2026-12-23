// Tema do menu e das janelas: a escolha da pessoa, ou o tema do sistema no automático.
export const MENU_THEMES = Object.freeze(['auto', 'light', 'dark']);

const DEFAULT_MENU_THEME = 'auto';
const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)';

export function normalizeMenuTheme(value) {
  return MENU_THEMES.includes(value) ? value : DEFAULT_MENU_THEME;
}

export function resolveMenuTheme(choice, prefersDark) {
  const theme = normalizeMenuTheme(choice);
  if (theme !== DEFAULT_MENU_THEME) return theme;
  return prefersDark ? 'dark' : 'light';
}

export class MenuTheme {
  constructor({ root, matchMedia }) {
    this.root = root;
    this.choice = DEFAULT_MENU_THEME;
    this.systemDark = matchMedia?.(SYSTEM_DARK_QUERY);
    this.systemDark?.addEventListener?.('change', () => this._paint());
  }

  apply(choice) {
    this.choice = normalizeMenuTheme(choice);
    this._paint();
  }

  _paint() {
    if (!this.root?.dataset) return;
    this.root.dataset.menuTheme = resolveMenuTheme(this.choice, Boolean(this.systemDark?.matches));
  }
}
