import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { CalendarDays } from 'lucide-react';

const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WEEKDAYS_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const pad2 = (n: number) => String(n).padStart(2, '0');
const toKey = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export function parseDateKey(key: string): Date | null {
  const [y, m, d] = String(key || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

/** "qui, 5 de novembro" */
export function formatDateLong(key: string) {
  const d = parseDateKey(key);
  if (!d) return key;
  return `${WEEKDAYS_LONG[d.getDay()]}, ${d.getDate()} de ${MONTHS_LONG[d.getMonth()]}`;
}

/** "qui, 5 nov" */
export function formatDateShort(key: string) {
  const d = parseDateKey(key);
  if (!d) return key;
  return `${WEEKDAYS_SHORT[d.getDay()].toLowerCase()}, ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

type DateStripProps = {
  value: string;
  onChange: (dateKey: string) => void;
  /** Primeiro dia selecionável (YYYY-MM-DD). */
  min: string;
  /** Dia sem expediente: aparece desabilitado. */
  isClosed?: (dateKey: string) => boolean;
  days?: number;
  label: string;
};

/** Faixa horizontal com os próximos dias + acesso a qualquer data. */
export function DateStrip({ value, onChange, min, isClosed, days = 21, label }: DateStripProps) {
  const list = useMemo(() => {
    const start = parseDateKey(min) || new Date();
    return Array.from({ length: days }).map((_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [min, days]);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!value) return;
    const el = scrollerRef.current?.querySelector<HTMLElement>(`[data-date="${value}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value]);

  const inStrip = list.some((d) => toKey(d) === value);

  return (
    <div>
      <div ref={scrollerRef} className="ui-scroll-x gap-1.5 -mx-1 px-1 pb-1" role="radiogroup" aria-label={label}>
        {list.map((d, i) => {
          const key = toKey(d);
          const closed = isClosed ? isClosed(key) : false;
          const selected = key === value;
          const showMonth = i === 0 || d.getDate() === 1;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={closed}
              data-date={key}
              onClick={() => onChange(key)}
              aria-label={`${formatDateLong(key)}${closed ? ' (fechado)' : ''}`}
              className={`flex-shrink-0 w-[58px] h-[68px] rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors ${
                selected
                  ? 'bg-brand-600 border-brand-600 text-brand-on'
                  : closed
                    ? 'border-transparent bg-transparent text-slate-300 cursor-not-allowed'
                    : 'bg-white border-slate-200 text-slate-800 hover:border-slate-400'
              }`}
            >
              <span className={`text-xs ${selected ? 'opacity-90' : closed ? '' : 'text-slate-500'}`}>{WEEKDAYS_SHORT[d.getDay()]}</span>
              <span className={`text-lg leading-none font-semibold ${closed ? 'line-through decoration-1' : ''}`}>{d.getDate()}</span>
              <span className={`text-[11px] leading-none h-3 ${selected ? 'opacity-90' : 'text-slate-500'}`}>{showMonth ? MONTHS_SHORT[d.getMonth()] : ''}</span>
            </button>
          );
        })}
        <label
          className={`relative flex-shrink-0 w-[76px] h-[68px] rounded-lg border flex flex-col items-center justify-center gap-1 text-xs font-medium cursor-pointer focus-within:ring-2 focus-within:ring-brand-600 ${
            value && !inStrip ? 'bg-brand-600 border-brand-600 text-brand-on' : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
          }`}
        >
          <CalendarDays className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
          {value && !inStrip ? formatDateShort(value).split(', ')[1] : 'Outra data'}
          <input
            type="date"
            min={min}
            value={value}
            onChange={(e) => e.target.value && onChange(e.target.value)}
            className="absolute inset-0 opacity-0 cursor-pointer"
            aria-label="Escolher outra data"
          />
        </label>
      </div>
    </div>
  );
}

type SlotGridProps = {
  slots: string[];
  value: string;
  onChange: (time: string) => void;
  label: string;
};

const PERIODS: Array<{ key: string; label: string; test: (h: number) => boolean }> = [
  { key: 'manha', label: 'Manhã', test: (h) => h < 12 },
  { key: 'tarde', label: 'Tarde', test: (h) => h >= 12 && h < 18 },
  { key: 'noite', label: 'Noite', test: (h) => h >= 18 },
];

/** Horários livres agrupados por período do dia. */
export function SlotGrid({ slots, value, onChange, label }: SlotGridProps) {
  const groups = PERIODS.map((p) => ({ ...p, items: slots.filter((s) => p.test(Number(s.slice(0, 2)))) })).filter((g) => g.items.length > 0);
  return (
    <div className="space-y-3" role="radiogroup" aria-label={label}>
      {groups.map((g) => (
        <div key={g.key}>
          <div className="mb-1.5 text-[13px] text-slate-500">{g.label}</div>
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
            {g.items.map((t) => {
              const selected = value === t;
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChange(t)}
                  className={`h-11 rounded-lg border text-[15px] font-medium transition-colors ${
                    selected
                      ? 'bg-brand-600 border-brand-600 text-brand-on'
                      : 'bg-white border-slate-200 text-slate-800 hover:border-brand-600 hover:text-brand-700'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Iniciais sem títulos ("Dr.", "Dra."). */
export function nameInitials(name: string) {
  const parts = String(name || '').trim().split(/\s+/).filter((w) => w && !/^(dr|dra|sr|sra)\.?$/i.test(w));
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

export function Avatar({ name, photoUrl, size = 40 }: { name: string; photoUrl?: string | null; size?: number }) {
  const url = String(photoUrl || '').trim();
  return (
    <span
      className="inline-flex flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-slate-600 font-semibold"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : nameInitials(name)}
    </span>
  );
}

// --- Cor da marca configurada pela empresa ---

function hexToRgb(hex: string): [number, number, number] | null {
  const m = String(hex || '').trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const raw = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16)];
}

const mix = (a: [number, number, number], b: [number, number, number], t: number) =>
  a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(' ');

function luminance([r, g, b]: [number, number, number]) {
  const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Converte a cor principal da empresa na escala --b-* usada pelos componentes. */
export function brandStyleFromHex(hex: string | null | undefined): CSSProperties | undefined {
  const rgb = hexToRgb(String(hex || ''));
  if (!rgb) return undefined;
  const white: [number, number, number] = [255, 255, 255];
  const black: [number, number, number] = [0, 0, 0];
  const onDark = luminance(rgb) < 0.4;
  return {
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
    '--b-on': onDark ? '255 255 255' : '20 20 20',
  } as CSSProperties;
}
