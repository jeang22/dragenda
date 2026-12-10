/** "1.234,56" / "1234.56" / "450" → centavos; null se inválido. */
export function parseBRLToCents(input: string): number | null {
  const s = String(input || '').replace(/[^\d.,]/g, '');
  if (!s) return null;
  // Vírgula = decimal BR; sem vírgula, "1.500" / "12.500.000" são milhares (nunca R$ 1,50).
  const thousandsOnly = !s.includes(',') && /^\d{1,3}(\.\d{3})+$/.test(s);
  const normalized = s.includes(',') || thousandsOnly ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export function centsToBRLInput(cents: number | null | undefined): string {
  if (cents == null) return '';
  return (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
