export type NormalizedCompanyId =
  | { ok: true; value: string }
  | { ok: false; message: string };

export function slugifyCompanyId(value: unknown) {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeCompanyId(value: unknown): NormalizedCompanyId {
  const slug = slugifyCompanyId(value);
  if (!slug) return { ok: false, message: 'ID da empresa é obrigatório.' };
  if (slug.length < 3) return { ok: false, message: 'ID da empresa deve ter no mínimo 3 caracteres.' };
  if (slug.length > 64) return { ok: false, message: 'ID da empresa deve ter no máximo 64 caracteres.' };
  if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(slug)) {
    return { ok: false, message: 'ID da empresa inválido. Use letras, números e hífen.' };
  }
  return { ok: true, value: slug };
}

export function isCompanyIdUniqueConstraint(error: unknown) {
  if ((error as any)?.code !== 'P2002') return false;

  const target = (error as any)?.meta?.target;
  const targets = Array.isArray(target) ? target.map(String) : [String(target || '')];

  return targets.some((item) => {
    const normalized = item.toLowerCase();
    return normalized === 'id' || normalized.includes('company_pkey') || normalized.includes('company_id_key');
  });
}
