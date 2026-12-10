export type UiMode = 'light' | 'dark';

export const UI_MODE_KEY = 'studiotime:ui-mode';

/** Modo salvo; sem escolha, segue a preferência do sistema. */
export function readUiMode(): UiMode {
  try {
    const saved = localStorage.getItem(UI_MODE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // armazenamento indisponível: segue o sistema
  }
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function saveUiMode(mode: UiMode) {
  try { localStorage.setItem(UI_MODE_KEY, mode); } catch { /* ignore */ }
}

/** Classes de tema para telas fora do painel (login, cadastro, recuperação de senha). */
export function authThemeClass() {
  return `agenda-theme studiotime-design-system auth-shell${readUiMode() === 'dark' ? ' ui-dark' : ''}`;
}
