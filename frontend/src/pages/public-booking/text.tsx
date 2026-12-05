export function sanitizeWhatsAppPhone(raw: string | null | undefined): string {
  return String(raw || '').replace(/\D+/g, '');
}

export function buildWhatsAppUrl(phoneRaw: string | null | undefined, message: string | null | undefined): string | null {
  const phone = sanitizeWhatsAppPhone(phoneRaw);
  if (!phone) return null;
  const base = `https://wa.me/${phone}`;
  const text = String(message || '').trim();
  if (!text) return base;
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function renderMultiline(text: string | null | undefined) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return null;

  return (
    <>
      {lines.map((line, idx) => (
        <span key={`${idx}-${line}`}>
          {line}
          {idx < lines.length - 1 ? <br /> : null}
        </span>
      ))}
    </>
  );
}

export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function splitFirstHighlight(text: string, highlight: string): { before: string; match: string; after: string } | null {
  const t = String(text || '');
  const h = String(highlight || '').trim();
  if (!t || !h) return null;
  try {
    const re = new RegExp(escapeRegExp(h), 'i');
    const m = t.match(re);
    if (!m || !m.index) {
      if (!m) return null;
      return { before: '', match: m[0], after: t.slice(m[0].length) };
    }
    const idx = m.index;
    return {
      before: t.slice(0, idx),
      match: t.slice(idx, idx + m[0].length),
      after: t.slice(idx + m[0].length),
    };
  } catch {
    return null;
  }
}
