export type PanelTheme = 'dark' | 'light';

export type PanelColors = {
  primary?: string;
  secondary?: string;
  accent?: string;
  /** Background da sidebar (ex.: #ffffff) */
  sidebarBg?: string;
  /** Cor do texto da sidebar (ex.: #0f172a) */
  sidebarText?: string;
  /** Background do header/topbar (ex.: #ffffff) */
  headerBg?: string;
  /** Background da página (ex.: #f8fafc) */
  pageBg?: string;
};

export type PanelBrightness = {
  /** 0.70 - 1.00 (aplicado apenas no modo claro) */
  lightBrightness?: number;
};

const COLOR_KEYS = {
  primary: '--primary-color',
  secondary: '--secondary-color',
  accent: '--accent-color',
  sidebarBg: '--sidebar-bg-color',
  sidebarText: '--sidebar-text-color',
  pageBg: '--panel-page-bg',
  headerBg: '--panel-header-bg',
  text: '--panel-text-color',
  surfaceBg: '--panel-surface-bg',
  surfaceHoverBg: '--panel-surface-hover-bg',
  surfaceBorder: '--panel-surface-border',
  surfaceMutedBg: '--panel-surface-muted-bg',
  inputBg: '--panel-input-bg',
  inputBorder: '--panel-input-border',
  textMuted: '--panel-text-muted',
  textSubtle: '--panel-text-subtle',
} as const;

const LIGHT_BASE_KEYS = {
  sidebarBg: '--panel-light-base-sidebar-bg',
  pageBg: '--panel-light-base-page-bg',
  headerBg: '--panel-light-base-header-bg',
  surfaceBg: '--panel-light-base-surface-bg',
  surfaceHoverBg: '--panel-light-base-surface-hover-bg',
  surfaceMutedBg: '--panel-light-base-surface-muted-bg',
  inputBg: '--panel-light-base-input-bg',
} as const;

const LIGHT_BASE = {
  sidebarBg: '#ffffff',
  pageBg: '#f8fafc',
  headerBg: '#ffffff',
  surfaceBg: '#ffffff',
  surfaceHoverBg: '#f1f5f9',
  surfaceMutedBg: '#f8fafc',
  inputBg: '#ffffff',
} as const;

function clamp(num: number, min: number, max: number) {
  return Math.min(max, Math.max(min, num));
}

function applyBrightnessToHex(hex: string, brightness: number) {
  const v = String(hex || '').trim();
  const m = v.match(/^#?([0-9a-f]{6})$/i);
  if (!m) return v;
  const raw = m[1];
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  const k = clamp(Number(brightness) || 1, 0, 1.5);
  const rr = clamp(Math.round(r * k), 0, 255).toString(16).padStart(2, '0');
  const gg = clamp(Math.round(g * k), 0, 255).toString(16).padStart(2, '0');
  const bb = clamp(Math.round(b * k), 0, 255).toString(16).padStart(2, '0');
  return `#${rr}${gg}${bb}`;
}

export function applyPanelLightBrightness(lightBrightness: number) {
  if (typeof document === 'undefined') return;
  const theme = (document.documentElement.dataset.panelTheme as PanelTheme | undefined) || 'dark';
  if (theme !== 'light') return;

  const b = clamp(Number(lightBrightness) || 1, 0.7, 1);
  document.documentElement.style.setProperty('--panel-light-brightness', String(b));

  const cs = getComputedStyle(document.documentElement);
  const baseSidebarBg = cs.getPropertyValue(LIGHT_BASE_KEYS.sidebarBg).trim() || LIGHT_BASE.sidebarBg;
  const basePageBg = cs.getPropertyValue(LIGHT_BASE_KEYS.pageBg).trim() || LIGHT_BASE.pageBg;
  const baseHeaderBg = cs.getPropertyValue(LIGHT_BASE_KEYS.headerBg).trim() || LIGHT_BASE.headerBg;
  const baseSurfaceBg = cs.getPropertyValue(LIGHT_BASE_KEYS.surfaceBg).trim() || LIGHT_BASE.surfaceBg;
  const baseSurfaceHoverBg = cs.getPropertyValue(LIGHT_BASE_KEYS.surfaceHoverBg).trim() || LIGHT_BASE.surfaceHoverBg;
  const baseSurfaceMutedBg = cs.getPropertyValue(LIGHT_BASE_KEYS.surfaceMutedBg).trim() || LIGHT_BASE.surfaceMutedBg;
  const baseInputBg = cs.getPropertyValue(LIGHT_BASE_KEYS.inputBg).trim() || LIGHT_BASE.inputBg;

  document.documentElement.style.setProperty(COLOR_KEYS.sidebarBg, applyBrightnessToHex(baseSidebarBg, b));
  document.documentElement.style.setProperty(COLOR_KEYS.pageBg, applyBrightnessToHex(basePageBg, b));
  document.documentElement.style.setProperty(COLOR_KEYS.headerBg, applyBrightnessToHex(baseHeaderBg, b));
  document.documentElement.style.setProperty(COLOR_KEYS.surfaceBg, applyBrightnessToHex(baseSurfaceBg, b));
  document.documentElement.style.setProperty(COLOR_KEYS.surfaceHoverBg, applyBrightnessToHex(baseSurfaceHoverBg, b));
  document.documentElement.style.setProperty(COLOR_KEYS.surfaceMutedBg, applyBrightnessToHex(baseSurfaceMutedBg, b));
  document.documentElement.style.setProperty(COLOR_KEYS.inputBg, applyBrightnessToHex(baseInputBg, b));
}

export function readPanelBrightnessFromStorage(storageKey: string): PanelBrightness | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const lbRaw = (parsed as any)?.lightBrightness;
    const lb = typeof lbRaw === 'number' ? clamp(lbRaw, 0.7, 1) : null;
    if (!lb) return null;
    return { lightBrightness: lb };
  } catch {
    return null;
  }
}

export function writePanelBrightnessToStorage(storageKey: string, brightness: PanelBrightness) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify({
      lightBrightness: typeof brightness.lightBrightness === 'number' ? clamp(brightness.lightBrightness, 0.7, 1) : undefined,
    }));
  } catch {
    // ignore
  }
}

export function applyPanelTheme(theme: PanelTheme) {
  if (typeof document === 'undefined') return;

  document.documentElement.dataset.panelTheme = theme;
  document.documentElement.classList.toggle('dark', theme === 'dark');

  // Defaults for theme-dependent vars (can be overridden later)
  if (theme === 'light') {
    document.documentElement.style.setProperty(LIGHT_BASE_KEYS.sidebarBg, LIGHT_BASE.sidebarBg);
    document.documentElement.style.setProperty(COLOR_KEYS.sidebarBg, LIGHT_BASE.sidebarBg);
    document.documentElement.style.setProperty(COLOR_KEYS.sidebarText, '#0f172a');
    document.documentElement.style.setProperty(LIGHT_BASE_KEYS.pageBg, LIGHT_BASE.pageBg);
    document.documentElement.style.setProperty(COLOR_KEYS.pageBg, LIGHT_BASE.pageBg);
    document.documentElement.style.setProperty(LIGHT_BASE_KEYS.headerBg, LIGHT_BASE.headerBg);
    document.documentElement.style.setProperty(COLOR_KEYS.headerBg, LIGHT_BASE.headerBg);
    document.documentElement.style.setProperty(COLOR_KEYS.text, '#0f172a');

    document.documentElement.style.setProperty(LIGHT_BASE_KEYS.surfaceBg, LIGHT_BASE.surfaceBg);
    document.documentElement.style.setProperty(COLOR_KEYS.surfaceBg, LIGHT_BASE.surfaceBg);
    document.documentElement.style.setProperty(LIGHT_BASE_KEYS.surfaceHoverBg, LIGHT_BASE.surfaceHoverBg);
    document.documentElement.style.setProperty(COLOR_KEYS.surfaceHoverBg, LIGHT_BASE.surfaceHoverBg);
    document.documentElement.style.setProperty(COLOR_KEYS.surfaceBorder, '#e5e7eb');
    document.documentElement.style.setProperty(LIGHT_BASE_KEYS.surfaceMutedBg, LIGHT_BASE.surfaceMutedBg);
    document.documentElement.style.setProperty(COLOR_KEYS.surfaceMutedBg, LIGHT_BASE.surfaceMutedBg);

    document.documentElement.style.setProperty(LIGHT_BASE_KEYS.inputBg, LIGHT_BASE.inputBg);
    document.documentElement.style.setProperty(COLOR_KEYS.inputBg, LIGHT_BASE.inputBg);
    document.documentElement.style.setProperty(COLOR_KEYS.inputBorder, '#d1d5db');

    document.documentElement.style.setProperty(COLOR_KEYS.textMuted, '#475569');
    document.documentElement.style.setProperty(COLOR_KEYS.textSubtle, '#64748b');
  } else {
    document.documentElement.style.setProperty(COLOR_KEYS.sidebarBg, '#0f172a');
    document.documentElement.style.setProperty(COLOR_KEYS.sidebarText, '#f3f4f6');
    document.documentElement.style.setProperty(COLOR_KEYS.pageBg, 'linear-gradient(135deg, #0f172a, #1f2937 40%, #020617)');
    document.documentElement.style.setProperty(COLOR_KEYS.headerBg, 'rgba(2, 6, 23, 0.60)');
    document.documentElement.style.setProperty(COLOR_KEYS.text, '#f8fafc');

    document.documentElement.style.setProperty(COLOR_KEYS.surfaceBg, 'rgba(255, 255, 255, 0.05)');
    document.documentElement.style.setProperty(COLOR_KEYS.surfaceHoverBg, 'rgba(255, 255, 255, 0.08)');
    document.documentElement.style.setProperty(COLOR_KEYS.surfaceBorder, 'rgba(255, 255, 255, 0.10)');
    document.documentElement.style.setProperty(COLOR_KEYS.surfaceMutedBg, 'rgba(2, 6, 23, 0.35)');

    document.documentElement.style.setProperty(COLOR_KEYS.inputBg, 'rgba(2, 6, 23, 0.60)');
    document.documentElement.style.setProperty(COLOR_KEYS.inputBorder, 'rgba(255, 255, 255, 0.10)');

    document.documentElement.style.setProperty(COLOR_KEYS.textMuted, 'rgba(248, 250, 252, 0.70)');
    document.documentElement.style.setProperty(COLOR_KEYS.textSubtle, 'rgba(248, 250, 252, 0.50)');
  }
}

export function applyPanelColors(colors: PanelColors) {
  if (typeof document === 'undefined') return;
  if (colors.primary) document.documentElement.style.setProperty(COLOR_KEYS.primary, colors.primary);
  if (colors.secondary) document.documentElement.style.setProperty(COLOR_KEYS.secondary, colors.secondary);
  if (colors.accent) document.documentElement.style.setProperty(COLOR_KEYS.accent, colors.accent);

  const theme = (document.documentElement.dataset.panelTheme as PanelTheme | undefined) || 'dark';
  if (colors.sidebarBg) {
    if (theme === 'light') document.documentElement.style.setProperty(LIGHT_BASE_KEYS.sidebarBg, colors.sidebarBg);
    document.documentElement.style.setProperty(COLOR_KEYS.sidebarBg, colors.sidebarBg);
  }

  if (colors.sidebarText) {
    document.documentElement.style.setProperty(COLOR_KEYS.sidebarText, colors.sidebarText);
  }
  if (colors.pageBg) {
    if (theme === 'light') document.documentElement.style.setProperty(LIGHT_BASE_KEYS.pageBg, colors.pageBg);
    document.documentElement.style.setProperty(COLOR_KEYS.pageBg, colors.pageBg);
  }
  if (colors.headerBg) {
    if (theme === 'light') document.documentElement.style.setProperty(LIGHT_BASE_KEYS.headerBg, colors.headerBg);
    document.documentElement.style.setProperty(COLOR_KEYS.headerBg, colors.headerBg);
  }
}

export function readPanelColorsFromStorage(storageKey: string): PanelColors | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    const primary = typeof parsed.primary === 'string' ? parsed.primary : undefined;
    const secondary = typeof parsed.secondary === 'string' ? parsed.secondary : undefined;
    const accent = typeof parsed.accent === 'string' ? parsed.accent : undefined;

    const sidebarBg = typeof (parsed as any).sidebarBg === 'string' ? (parsed as any).sidebarBg : undefined;
    const headerBg = typeof (parsed as any).headerBg === 'string' ? (parsed as any).headerBg : undefined;
    const pageBg = typeof (parsed as any).pageBg === 'string' ? (parsed as any).pageBg : undefined;

    if (!primary && !secondary && !accent && !sidebarBg && !headerBg && !pageBg) return null;
    return { primary, secondary, accent, sidebarBg, headerBg, pageBg };
  } catch {
    return null;
  }
}

export function writePanelColorsToStorage(storageKey: string, colors: PanelColors) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify({
      primary: colors.primary,
      secondary: colors.secondary,
      accent: colors.accent,
      sidebarBg: colors.sidebarBg,
      headerBg: colors.headerBg,
      pageBg: colors.pageBg,
    }));
  } catch {
    // ignore
  }
}
