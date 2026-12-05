

export function normalizeEmail(raw: unknown) {
  const value = String(raw || '').trim().toLowerCase();
  return value || null;
}
export function normalizePhone(raw: unknown) {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits || null;
}
export function normalizePhoneForWhatsapp(raw: unknown): string | null {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (!digits) return null;

  // Prefer E.164-like for Brazil when possible
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}
export function minutesToHHMM(min: number) {
  const clamped = Math.max(0, Math.min(1439, Math.round(Number(min) || 0)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}
export function normalizeBirthDate(raw: unknown): string | null {
  const value = String(raw || '').trim();
  if (!value) return null;

  // Preferencial: YYYY-MM-DD (input type="date")
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // Fallback: DD/MM/YYYY
  const br = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;

  return null;
}
export function formatDateBR(date: Date): string {
  try {
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
export function formatTimeBR(date: Date): string {
  try {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return date.toISOString().slice(11, 16);
  }
}
export function getWaitlistMetaRoot(metadata: any) {
  const root = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
  const whatsapp = (root as any).whatsapp && typeof (root as any).whatsapp === 'object' && !Array.isArray((root as any).whatsapp)
    ? (root as any).whatsapp
    : {};
  return { root, whatsapp };
}
export function toNumber(raw: unknown, fallback = 0) {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}
export function normalizeDurationMinutes(raw: unknown): number {
  const n = Math.round(toNumber(raw, 0));
  if (!Number.isFinite(n) || n <= 0) return 30;
  return Math.max(5, n);
}
export function parseYYYYMMDD(dateStr: string): { year: number; month: number; day: number } | null {
  const [y, m, d] = String(dateStr || '').trim().split('-').map((v) => Number(v));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  if (y < 1970 || y > 9999 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { year: y, month: m, day: d };
}
export function parseHHMMToMinutes(raw: unknown): number | null {
  const v = String(raw ?? '').trim();
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(v);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return hh * 60 + mm;
}
export function clampMinuteWindow(win: { startMin: number; endMin: number }) {
  const startMin = Math.max(0, Math.min(1440, Math.round(win.startMin)));
  const endMin = Math.max(0, Math.min(1440, Math.round(win.endMin)));
  return { startMin, endMin };
}
export function isWaitlistTableMissingError(err: any): boolean {
  const code = String(err?.code || '').trim();
  if (code !== 'P2021') return false;
  const table = String(err?.meta?.table || '').trim();
  return table.includes('AgendaWaitlistEntry');
}
export function normalizePhoneDigits(raw: unknown) {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  // BR: aceitar com ou sem DDI 55 (ex: 5585... == 85...)
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits;
}
export function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + Math.max(0, minutes) * 60000);
}
export function safeAmountFromCents(priceCents: number | null): number {
  const cents = Number(priceCents);
  if (!Number.isFinite(cents) || cents <= 0) return 0;
  return Math.round((cents / 100) * 100) / 100;
}
export function toFiniteNumber(raw: unknown, fallback = 0) {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}
