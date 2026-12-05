export type TotemBasePath =
  | { kind: 'public'; slug: string }
  | { kind: 'company'; companyId: string }
  | { kind: 'avaliacao'; companyId: string }
  | { kind: 'totem'; companyId: string; totemSlug: string };

function normalizeSegment(seg?: string) {
  const s = String(seg ?? '').trim();
  return s;
}

function encodePathSegment(path: string) {
  return path
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => encodeURIComponent(p))
    .join('/');
}

/**
 * Monta paths compatíveis com as rotas atuais:
 * - Público: /f/:slug/app[/...]
 * - Totem (multiempresa): /totem/:companyId/:totemSlug[/...]
 */
export function buildTotemPath(base: TotemBasePath, route?: string) {
  const segment = normalizeSegment(route);

  if (base.kind === 'public') {
    const root = `/f/${encodeURIComponent(base.slug)}/app`;
    return segment ? `${root}/${encodePathSegment(segment)}` : root;
  }

  if (base.kind === 'company') {
    const root = `/senha/${encodeURIComponent(base.companyId)}`;
    return segment ? `${root}/${encodePathSegment(segment)}` : root;
  }

  if (base.kind === 'avaliacao') {
    const root = `/avaliacao/${encodeURIComponent(base.companyId)}`;
    return segment ? `${root}/${encodePathSegment(segment)}` : root;
  }

  const root = `/totem/${encodeURIComponent(base.companyId)}/${encodeURIComponent(base.totemSlug)}`;
  return segment ? `${root}/${encodePathSegment(segment)}` : root;
}
