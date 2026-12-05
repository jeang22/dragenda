import type { CSSProperties, ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, FileText, Home, PenTool, FileCheck2, Folder, LayoutGrid, Shield } from 'lucide-react';

import { getTotemApiBaseUrl } from '@/totem/public/apiBase';
import { decodeTotemRuntimeImage, isTotemRuntimeAssetDecoded } from '@/totem/offline/runtimeAssetPreload';

const API_URL = getTotemApiBaseUrl();

export function normalizeMediaUrl(url: unknown): string {
  const value = String(url || '').trim();
  if (!value) return '';
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  if (value.startsWith('/')) {
    const base = String(API_URL || '').trim().replace(/\/$/, '');
    return base ? `${base}${value}` : value;
  }
  return '';
}

export function cartorioIconForLabel(label: string) {
  const text = String(label || '').trim().toLowerCase();
  if (text.includes('imóve') || text.includes('imove')) return Home;
  if (text.includes('firma')) return PenTool;
  if (text.includes('autentica')) return FileCheck2;
  if (text.includes('procura')) return Folder;
  if (text.includes('outros')) return LayoutGrid;
  if (text.includes('registro')) return FileText;
  return FileText;
}

export function CartorioLayout(props: {
  title: string;
  subtitle: string;
  backgroundColor: string;
  backgroundImage?: string;
  logoUrl?: string;
  logoBackgroundEnabled?: boolean;
  logoBackgroundColor?: string;
  onBack?: () => void;
  fullScreen?: boolean;
  layoutMode?: 'full' | 'cards';
  children: ReactNode;
}) {
  const bgImg = normalizeMediaUrl(props.backgroundImage);
  const logo = normalizeMediaUrl(props.logoUrl);
  const fullScreen = props.fullScreen !== false;
  const layoutMode = props.layoutMode ?? 'full';
  const logoBackgroundEnabled = props.logoBackgroundEnabled === true;
  const logoBackgroundColor = normalizeCssColor(props.logoBackgroundColor) || '#ffffff';
  const [decodedBackgroundUrl, setDecodedBackgroundUrl] = useState(() => bgImg);
  const [decodedLogoUrl, setDecodedLogoUrl] = useState(() => logo);

  useEffect(() => {
    let cancelled = false;
    if (!bgImg) {
      setDecodedBackgroundUrl('');
      return;
    }
    if (isTotemRuntimeAssetDecoded(bgImg)) {
      setDecodedBackgroundUrl(bgImg);
      return;
    }
    setDecodedBackgroundUrl(bgImg);
    void decodeTotemRuntimeImage(bgImg).then(() => {
      if (!cancelled) setDecodedBackgroundUrl(bgImg);
    });
    return () => { cancelled = true; };
  }, [bgImg]);

  useEffect(() => {
    let cancelled = false;
    if (!logo) {
      setDecodedLogoUrl('');
      return;
    }
    if (isTotemRuntimeAssetDecoded(logo)) {
      setDecodedLogoUrl(logo);
      return;
    }
    setDecodedLogoUrl(logo);
    void decodeTotemRuntimeImage(logo).then(() => {
      if (!cancelled) setDecodedLogoUrl(logo);
    });
    return () => { cancelled = true; };
  }, [logo]);

  const logoNode = (
    <div
      className={[
        'mx-auto flex items-center justify-center text-white',
        logoBackgroundEnabled ? 'rounded-[28px] px-5 py-4 shadow-2xl border border-white/25' : '',
      ].join(' ')}
      style={logoBackgroundEnabled ? { backgroundColor: logoBackgroundColor } : undefined}
    >
      {decodedLogoUrl ? (
        <img src={decodedLogoUrl} alt="Logo" className="h-16 sm:h-20 md:h-28 w-auto max-w-[70vw] sm:max-w-[520px] object-contain" />
      ) : logo ? (
        <div className="h-16 sm:h-20 md:h-28 w-[160px] max-w-[70vw]" aria-hidden />
      ) : (
        <Shield className="h-10 w-10 sm:h-14 sm:w-14" strokeWidth={1.8} />
      )}
    </div>
  );

  return (
    <div
      className={`${fullScreen ? 'h-screen min-h-screen w-screen' : 'h-full min-h-full w-full'} relative overflow-hidden font-sans`}
      style={{
        height: fullScreen ? '100vh' : undefined,
        minHeight: fullScreen ? '100vh' : undefined,
        backgroundColor: props.backgroundColor,
        ...(decodedBackgroundUrl
          ? {
              backgroundImage: `url(${decodedBackgroundUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundRepeat: 'no-repeat',
            }
          : null),
      }}
    >
      {props.onBack ? (
        <button
          type="button"
          onClick={props.onBack}
          className="absolute top-3 left-3 sm:top-6 sm:left-6 z-20 inline-flex items-center gap-2 rounded-2xl bg-slate-950/90 hover:bg-slate-900 text-white font-black px-4 py-3 sm:px-5 backdrop-blur-md border border-white/90 shadow-[0_14px_35px_rgba(0,0,0,0.45),0_0_0_2px_rgba(15,23,42,0.35)] transition-transform active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={3} />
          <span>Voltar</span>
        </button>
      ) : null}

      {layoutMode === 'cards' ? (
        // Modo cards: centraliza o bloco (logo/títulos + cards) e deixa o grid encolher.
        <div className="relative z-10 h-full w-full flex items-center justify-center px-4 sm:px-8">
          <div className="w-full max-w-[min(1560px,96vw)] flex flex-col items-center text-center text-white py-4 sm:py-6 md:py-8">
            <div className="mb-3 sm:mb-5">
              {logoNode}
            </div>

            <h1 className="text-2xl sm:text-4xl md:text-5xl font-bold leading-tight drop-shadow-sm">{props.title}</h1>
            <p className="mt-1 sm:mt-2 text-sm sm:text-lg md:text-xl leading-snug text-white/95 drop-shadow-sm">{props.subtitle}</p>

            <div className="w-full min-h-0 mt-4 sm:mt-6">{props.children}</div>
          </div>
        </div>
      ) : (
        // Modo full: preserva o comportamento antigo (header em cima, conteúdo com altura cheia).
        <div className="relative z-10 h-full w-full flex flex-col items-center">
          <div className="pt-5 sm:pt-8 md:pt-10 px-4 sm:px-8 text-center text-white w-full max-w-3xl">
            <div className="mb-3 sm:mb-5">
              {logoNode}
            </div>

            <h1 className="text-2xl sm:text-4xl md:text-5xl font-bold leading-tight drop-shadow-sm">{props.title}</h1>
            <p className="mt-1 sm:mt-2 text-sm sm:text-lg md:text-xl leading-snug text-white/95 drop-shadow-sm">{props.subtitle}</p>
          </div>

          <div className="flex-1 min-h-0 w-full flex items-center justify-center py-5 sm:py-10 px-4 sm:px-8">
            <div className="w-full max-w-5xl h-full min-h-0">{props.children}</div>
          </div>
        </div>
      )}

      <div className="absolute inset-0 bg-black/10 pointer-events-none" aria-hidden />
    </div>
  );
}

function normalizeCssColor(value: unknown): string | undefined {
  const v = String(value ?? '').trim();
  return v ? v : undefined;
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function labelScaleForText(text: string) {
  const t = String(text || '').trim();
  const len = t.length;
  if (!len) return 1;
  // Keep single-line labels inside cards even with internal padding.
  // Start scaling a bit earlier (e.g. "PRIORIDADE") to avoid side clipping.
  if (len <= 9) return 1;
  if (len <= 12) return 0.92;
  if (len <= 16) return 0.86;
  if (len <= 22) return 0.8;
  if (len <= 30) return 0.72;
  if (len <= 40) return 0.64;
  return 0.58;
}

export type CartorioCardItem = {
  key: string;
  label: string;
  description?: string;
  ctaLabel?: string;
  data?: unknown;
  icon?: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  watermark?: string;
};

export type CartorioCardStyle = {
  variant?: 'solid' | 'outline';
  backgroundColor?: string;
  textColor?: string;
  titleBgEnabled?: boolean;
  titleBgColor?: string;
  titleTextColor?: string;
  opacity?: number;
  iconColor?: string;
  showIcon?: boolean;
  solid?: boolean;
};

export function CartorioCardsGrid(props: {
  items: CartorioCardItem[];
  style?: CartorioCardStyle;
  maxCols?: 1 | 2 | 3 | 4;
  cols?: 1 | 2 | 3 | 4;
  renderItem?: (item: CartorioCardItem) => ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0 });

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const nextW = Math.max(0, Math.round(rect.width));
      setSize((prev) => (Math.abs(prev.w - nextW) < 1 ? prev : { w: nextW }));
    };
    update();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => update());
      ro.observe(el);
    }
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      ro?.disconnect();
    };
  }, []);

  const computed = useMemo(() => {
    const count = props.items.length;
    const maxCols = props.maxCols ?? 4;
    const forcedCols = props.cols;
    const w = size.w;
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 0;
    const isTwo = count === 2;
    const isOne = count === 1;
    const compact = w < 640 || viewportH < 760;
    const gap = isTwo
      ? clamp(Math.round(w * (compact ? 0.05 : 0.08)), 12, compact ? 24 : 48)
      : clamp(Math.round(w * 0.04), 12, 40);

    if (!count || w <= 0) {
      return {
        cols: Math.min(2, Math.max(1, count || 1)),
        rows: 1,
        cardW: 220,
        cardH: 220,
        iconSize: 64,
        labelSize: 30,
        gap,
        padX: 24,
        padY: 24,
        radius: 24,
      };
    }

    let cols = 1;
    if (forcedCols) {
      cols = clamp(forcedCols, 1, maxCols) as any;
    } else {
      if (count === 1) cols = 1;
      else if (count === 2) cols = 2;
      else if (count <= 4) cols = 2;
      else if (count <= 6) cols = 3;
      else cols = 4;
      cols = Math.min(cols, maxCols);
    }

    const rows = Math.max(1, Math.ceil(count / cols));
    const cellW = (w - gap * (cols - 1)) / cols;

    // Reservar espaço vertical para logo/títulos. Quanto mais cards, menor a reserva (header "sobe").
    const reservePct = count <= 2 ? 0.30 : count <= 4 ? 0.24 : 0.18;
    const headerReserve = clamp(Math.round(viewportH * reservePct), 220, 540);
    const maxGridH = Math.max(0, viewportH - headerReserve);
    const cellH = rows > 0 ? (maxGridH - gap * (rows - 1)) / rows : maxGridH;

    // Largura: no caso de 2 cards, tenta bater 420px. Caso contrário, limita em 420.
    const cardW = Math.max(0, Math.min(cellW, 420));

    // Altura: cresce com menos cards, mas com teto pra não ficar gigante.
    // Mantém proporção "tall" parecida com o layout do totem.
    const maxAspect = count <= 2 ? 1.7 : count <= 4 ? 1.55 : 1.4;
    const maxCardH = cardW > 0 ? cardW * maxAspect : 0;
    const cardH = Math.max(0, Math.min(cellH, maxCardH));

    const sizeRef = Math.min(cardW || 0, cardH || 0);

    // Scale icon/label with card size. Targets: label ~28-32px when possible.
    const iconSize = clamp(Math.round(sizeRef * 0.34), 30, 96);
    const labelSize = clamp(Math.round(sizeRef * 0.16), 18, 42);

    // Padding e radius respondem ao tamanho, mas batem o spec quando há 2 cards grandes.
    const padX = isTwo && !compact ? 48 : clamp(Math.round(sizeRef * 0.115), 12, 44);
    const padY = isTwo && !compact ? 72 : clamp(Math.round(sizeRef * 0.171), 14, 64);
    const radius = isTwo && !compact ? 36 : clamp(Math.round(sizeRef * 0.086), 16, 34);

    const innerGap = isTwo && !compact ? 36 : clamp(Math.round(sizeRef * 0.09), 10, 32);

    // Se ficar estreito demais, tenta reduzir colunas (exceto quando são 2 opções).
    if (!isOne && !isTwo && cols > 1 && cellW < 260) {
      const fallbackCols = Math.max(1, cols - 1);
      const fallbackRows = Math.max(1, Math.ceil(count / fallbackCols));
      const fallbackCellW = (w - gap * (fallbackCols - 1)) / fallbackCols;
      const fallbackCellH = fallbackRows > 0 ? (maxGridH - gap * (fallbackRows - 1)) / fallbackRows : maxGridH;
      const fallbackCardW = Math.max(0, Math.min(fallbackCellW, 420));
      const fallbackMaxCardH = fallbackCardW > 0 ? fallbackCardW * maxAspect : 0;
      const fallbackCardH = Math.max(0, Math.min(fallbackCellH, fallbackMaxCardH));
      const fallbackSizeRef = Math.min(fallbackCardW || 0, fallbackCardH || 0);
      return {
        cols: fallbackCols,
        rows: fallbackRows,
        cardW: fallbackCardW,
        cardH: fallbackCardH,
        iconSize: clamp(Math.round(fallbackSizeRef * 0.34), 30, 92),
        labelSize: clamp(Math.round(fallbackSizeRef * 0.16), 18, 36),
        gap,
        padX: clamp(Math.round(fallbackSizeRef * 0.115), 16, 44),
        padY: clamp(Math.round(fallbackSizeRef * 0.171), 16, 64),
        radius: clamp(Math.round(fallbackSizeRef * 0.086), 18, 34),
      };
    }

    return { cols, rows, cardW, cardH, iconSize, labelSize, gap, padX, padY, radius, innerGap };
  }, [props.items.length, props.maxCols, size.w]);

  const gridStyle: CSSProperties = {
    ['--cartorio-card-w' as any]: `${(computed as any).cardW ?? 0}px`,
    ['--cartorio-card-h' as any]: `${(computed as any).cardH ?? 0}px`,
    ['--cartorio-icon-size' as any]: `${computed.iconSize}px`,
    ['--cartorio-label-size' as any]: `${computed.labelSize}px`,
    ['--cartorio-card-pad-x' as any]: `${computed.padX}px`,
    ['--cartorio-card-pad-y' as any]: `${computed.padY}px`,
    ['--cartorio-card-radius' as any]: `${computed.radius}px`,
    ['--cartorio-card-inner-gap' as any]: `${(computed as any).innerGap ?? 24}px`,
  };

  return (
    <div ref={hostRef} className="w-full">
      <div
        className="grid place-content-center justify-items-center"
        style={{
          ...gridStyle,
          gridTemplateColumns: `repeat(${computed.cols}, var(--cartorio-card-w))`,
          gridAutoRows: `var(--cartorio-card-h)`,
          gap: `${computed.gap}px`,
        }}
      >
        {props.items.map((it) =>
          props.renderItem ? (
            <div key={it.key} className="w-full h-full">
              {props.renderItem(it)}
            </div>
          ) : (
            <CartorioCard
              key={it.key}
              label={it.label}
              description={it.description}
              ctaLabel={it.ctaLabel}
              onClick={it.onClick}
              disabled={it.disabled}
              watermark={it.watermark}
              icon={it.icon}
              style={props.style}
            />
          ),
        )}
      </div>
    </div>
  );
}

export function CartorioCard(props: {
  icon?: ReactNode;
  label: string;
  description?: string;
  ctaLabel?: string;
  onClick: () => void;
  disabled?: boolean;
  watermark?: string;
  style?: CartorioCardStyle;
}) {
  const variant = props.style?.variant ?? 'solid';
  const bg = normalizeCssColor(props.style?.backgroundColor);
  const text = normalizeCssColor(props.style?.textColor);
  const titleBgEnabled = props.style?.titleBgEnabled === true;
  const titleBg = normalizeCssColor(props.style?.titleBgColor);
  const titleText = normalizeCssColor(props.style?.titleTextColor);
  const iconColor = normalizeCssColor(props.style?.iconColor);
  const opacity = typeof props.style?.opacity === 'number' ? clamp(props.style.opacity, 0, 1) : undefined;
  const showIcon = props.style?.showIcon !== false;

  const fallbackSolidBg = 'rgba(255, 255, 255, 0.95)';
  const labelScale = useMemo(() => labelScaleForText(props.label), [props.label]);

  const effectiveBg = variant === 'solid' ? (bg || fallbackSolidBg) : 'transparent';
  const isTransparentBg = String(effectiveBg).trim().toLowerCase() === 'transparent';

  const rootStyle: CSSProperties = {
    backgroundColor: 'transparent',
    ...(variant === 'outline' && bg ? { borderColor: bg } : null),
    ...(text ? { color: text } : null),
    width: '100%',
    height: '100%',
    borderRadius: 'var(--cartorio-card-radius, 24px)',
    padding: 'var(--cartorio-card-pad-y, 24px) var(--cartorio-card-pad-x, 24px)',
  };

  const accentColor = iconColor || titleBg || undefined;

  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      style={rootStyle}
      className={
        'relative border border-slate-200 active:scale-[0.995] transition-transform flex flex-col items-center justify-center disabled:opacity-70 disabled:cursor-not-allowed select-none text-slate-900 ' +
        (isTransparentBg ? 'shadow-none' : 'shadow-sm')
      }
    >
      {variant === 'solid' && !isTransparentBg ? (
        <span
          aria-hidden
          className="absolute inset-0"
          style={{
            backgroundColor: effectiveBg,
            opacity: typeof opacity === 'number' ? opacity : 1,
            borderRadius: 'var(--cartorio-card-radius, 24px)',
          }}
        />
      ) : null}

      {props.disabled && props.watermark ? (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden>
          <span className="text-2xl md:text-3xl font-bold uppercase tracking-wide text-slate-500/50 rotate-[-12deg]">
            {props.watermark}
          </span>
        </div>
      ) : null}
      <div className="relative w-full h-full flex flex-col items-center" style={{ gap: 'var(--cartorio-card-inner-gap, 24px)' }}>
        {showIcon ? (
          <div
            className="flex items-center justify-center text-slate-700 rounded-full bg-slate-100/80"
            style={{
              width: 'calc(var(--cartorio-icon-size) * 1.25)',
              height: 'calc(var(--cartorio-icon-size) * 1.25)',
              fontSize: 'var(--cartorio-icon-size)',
              ...(iconColor ? ({ color: iconColor } as CSSProperties) : null),
            }}
          >
            {props.icon}
          </div>
        ) : null}

        <div className="text-center w-full">
          <span
            className={
              'inline-block leading-tight whitespace-nowrap overflow-visible text-clip ' +
              (props.ctaLabel ? 'font-extrabold tracking-widest uppercase' : 'font-semibold')
            }
            style={{
              fontSize: `calc(var(--cartorio-label-size) * ${labelScale})`,
              ...(titleBgEnabled && titleBg
                ? {
                    backgroundColor: titleBg,
                    padding: '8px 12px',
                    borderRadius: '14px',
                  }
                : null),
              ...(titleText ? ({ color: titleText } as CSSProperties) : null),
            }}
          >
            {props.label}
          </span>

          {props.description ? (
            <div className="mt-3 text-sm sm:text-base font-medium text-slate-500 leading-snug whitespace-pre-line">
              {props.description}
            </div>
          ) : null}
        </div>

        {props.ctaLabel ? (
          <span
            className="w-full inline-flex items-center justify-center py-4 rounded-2xl font-extrabold tracking-widest text-sm sm:text-base"
            style={
              iconColor
                ? ({ backgroundColor: iconColor, color: '#fff' } as CSSProperties)
                : ({ backgroundColor: '#0f172a', color: '#fff' } as CSSProperties)
            }
            aria-hidden
          >
            {props.ctaLabel}
          </span>
        ) : null}
      </div>
    </button>
  );
}
