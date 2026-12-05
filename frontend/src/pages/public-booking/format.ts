export function formatMoneyBRLFromCents(cents: number | null | undefined): string {
  const n = Number(cents);
  if (!Number.isFinite(n) || n <= 0) return '—';
  try {
    return (n / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  } catch {
    return `R$ ${(n / 100).toFixed(2)}`;
  }
}

export function formatMoneyBRL(amount: number | null | undefined): string {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return '—';
  try {
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  } catch {
    return `R$ ${n.toFixed(2)}`;
  }
}

export function formatDateTimeBR(iso: string): { date: string; time: string } {
  const d = new Date(String(iso || ''));
  if (Number.isNaN(d.getTime())) return { date: String(iso || ''), time: '' };
  try {
    return {
      date: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      time: d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    };
  } catch {
    return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16) };
  }
}

export function isoToDateTimeLocalValue(iso: string): string {
  const d = new Date(String(iso || ''));
  if (Number.isNaN(d.getTime())) return '';
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
