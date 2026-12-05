export function formatCustomerNameTwoFirst(fullName: string): string {
  const trimmed = String(fullName || '').trim();
  if (!trimmed) return '';

  const parts = trimmed.split(/\s+/).filter(Boolean);
  return parts[0] || '';
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function renderWhatsAppTemplate(
  template: string,
  vars: Record<string, unknown> = {}
): string {
  const base = String(template || '');
  if (!base) return '';

  // Special rule: {{nome}} uses first name only
  const normalizedVars: Record<string, string> = {};
  for (const [key, value] of Object.entries(vars || {})) {
    if (key === 'nome') {
      normalizedVars[key] = formatCustomerNameTwoFirst(String(value ?? ''));
    } else {
      normalizedVars[key] = value == null ? '' : String(value);
    }
  }

  let out = base;
  for (const [key, value] of Object.entries(normalizedVars)) {
    const re = new RegExp(`\\{\\{\\s*${escapeRegExp(key)}\\s*\\}\\}`, 'g');
    out = out.replace(re, value);
  }

  return out;
}
