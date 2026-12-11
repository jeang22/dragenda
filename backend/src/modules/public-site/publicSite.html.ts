/**
 * HTML do site público (/agenda/:slug) já com a cor e os dados do estúdio.
 * Sem isso a página pintava a cor padrão do tema até a resposta de /ui chegar.
 */

type Rgb = [number, number, number];

// Espelha resolveProfileKey + themeClass de frontend/src/agenda/profile/profiles.ts.
const SITE_CLASS: Record<string, string> = {
  studio: 'site-studio',
  tatuagem: 'site-barber',
  barbearia: 'site-barber',
  barber: 'site-barber',
};

function hexToRgb(hex: string): Rgb | null {
  const m = String(hex || '').trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const raw = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16)];
}

const mix = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(' ');

function luminance([r, g, b]: Rgb) {
  const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Mesma escala --b-* de brandStyleFromHex (frontend/src/pages/public-booking/parts.tsx). */
export function brandCssVars(hex: string | null | undefined): string | null {
  const rgb = hexToRgb(String(hex || ''));
  if (!rgb) return null;
  const white: Rgb = [255, 255, 255];
  const black: Rgb = [0, 0, 0];
  const vars: Record<string, string> = {
    '--b-50': mix(rgb, white, 0.92),
    '--b-100': mix(rgb, white, 0.84),
    '--b-200': mix(rgb, white, 0.68),
    '--b-300': mix(rgb, white, 0.5),
    '--b-400': mix(rgb, white, 0.25),
    '--b-500': mix(rgb, white, 0.1),
    '--b-600': rgb.join(' '),
    '--b-700': mix(rgb, black, 0.15),
    '--b-800': mix(rgb, black, 0.3),
    '--b-900': mix(rgb, black, 0.45),
    '--b-on': luminance(rgb) < 0.4 ? '255 255 255' : '20 20 20',
  };
  return Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';');
}

/** JSON seguro dentro de <script>: nada no conteúdo do estúdio fecha a tag. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(new RegExp(String.fromCharCode(0x2028), 'g'), '\\u2028')
    .replace(new RegExp(String.fromCharCode(0x2029), 'g'), '\\u2029');
}

export type PublicUiPayload = { ui?: { primaryColor?: string | null } | null; profile?: string | null } & Record<string, unknown>;

export function injectPublicSite(template: string, payload: PublicUiPayload | null): string {
  if (!payload) return template;
  const siteClass = SITE_CLASS[String(payload.profile || '').trim().toLowerCase()] || 'site-agenda';
  const vars = brandCssVars(payload.ui?.primaryColor);
  // html[data-studio]:root vence html.site-* (CSS do tema) mesmo se este vier depois.
  const style = vars ? `<style id="studio-brand">html[data-studio]:root{${vars}}</style>` : '';
  const head = `${style}<script>window.__PUBLIC_AGENDA_UI__=${scriptJson(payload)};</script>`;
  return template
    .replace(/<html\b/i, `<html class="${siteClass}" data-studio`)
    .replace(/<\/head>/i, `${head}</head>`);
}
