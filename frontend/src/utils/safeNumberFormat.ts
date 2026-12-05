type SafeNumberFormatOptions = Intl.NumberFormatOptions & {
  fallbackFractionDigits?: number;
};

function clampFractionDigits(raw: unknown, fallback: number) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(20, Math.max(0, Math.trunc(n)));
}

export function safeNumberFormat(value: unknown, options: SafeNumberFormatOptions = {}, locale = 'pt-BR') {
  const fallbackDigits = clampFractionDigits(options.fallbackFractionDigits, 2);
  const n = Number(value);
  const safeValue = Number.isFinite(n) ? n : 0;

  const minimumFractionDigits = clampFractionDigits(options.minimumFractionDigits, options.style === 'currency' ? fallbackDigits : 0);
  const maximumFractionDigits = Math.max(
    minimumFractionDigits,
    clampFractionDigits(options.maximumFractionDigits, minimumFractionDigits)
  );

  const safeOptions: Intl.NumberFormatOptions = {
    ...options,
    minimumFractionDigits,
    maximumFractionDigits,
  };
  delete (safeOptions as SafeNumberFormatOptions).fallbackFractionDigits;

  try {
    return new Intl.NumberFormat(locale, safeOptions).format(safeValue);
  } catch {
    try {
      return safeValue.toLocaleString(locale, {
        minimumFractionDigits,
        maximumFractionDigits,
      });
    } catch {
      return String(Math.round(safeValue));
    }
  }
}

export function safeCurrencyFormat(value: unknown, options: SafeNumberFormatOptions = {}) {
  return safeNumberFormat(value, {
    style: 'currency',
    currency: 'BRL',
    fallbackFractionDigits: 2,
    ...options,
  });
}
