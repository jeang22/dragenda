export function normalizeRoleName(role: unknown) {
  const normalized = String(role || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_');

  if (normalized === 'super_admin') return 'superadmin';
  return normalized;
}

export function isCompanyAdminRole(role: unknown) {
  const normalized = normalizeRoleName(role);
  return [
    'admin',
    'administrador',
    'company_admin',
    'tenant_admin',
    'tenant_owner',
    'clinic_admin',
    'church_admin',
    'queue_admin',
    'master_admin',
    'superadmin',
  ].includes(normalized);
}
