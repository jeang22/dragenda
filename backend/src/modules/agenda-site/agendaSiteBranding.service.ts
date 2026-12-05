import { prisma } from '../../infra/prisma';

function isPlainObject(value: any): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function safeText(raw: unknown): string {
  return String(raw ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
}

export async function getAgendaCompanyDisplayName(companyId: string): Promise<string> {
  const [company, site] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true, segment: true } }),
    prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: 'agenda_site' } },
      select: { configValue: true },
    }),
  ]);

  const cfg = isPlainObject(site?.configValue) ? (site?.configValue as any) : {};
  const brandName = safeText(cfg?.brandName || cfg?.empresa);

  const segment = safeText(company?.segment).toLowerCase();
  let name = brandName || safeText(company?.name);

  // Studio: evita prefixos de produto no WhatsApp quando não há brandName definido.
  if (!brandName && segment === 'studio') {
    name = name.replace(/^VIA\s+/i, '').trim();
  }

  return name;
}
