import { prisma } from '../../infra/prisma';
import { isAgendaSegment } from '../../utils/segment';

export function normalizePositiveInt(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() === '' ? NaN : Number(value);
  if (!Number.isFinite(n)) return null;
  const asInt = Math.floor(n);
  if (asInt <= 0) return null;
  return asInt;
}
export function extractProfessionalLimitFromPlanModules(modules: any): number | null {
  const m = modules && typeof modules === 'object' && !Array.isArray(modules) ? modules : {};
  const limits = (m as any).limits && typeof (m as any).limits === 'object' && !Array.isArray((m as any).limits) ? (m as any).limits : {};
  return (
    normalizePositiveInt((limits as any).professionals) ||
    normalizePositiveInt((limits as any).professionalLimit) ||
    normalizePositiveInt((m as any).professionalLimit)
  );
}
export async function getAgendaProfessionalLimit(companyId: string): Promise<number | null> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, segment: true, saasPlanId: true },
  });

  const segment = String(company?.segment || '').trim().toLowerCase();
  if (!company?.id || !isAgendaSegment(segment)) return null;
  if (!company.saasPlanId) return null;

  const plan = await prisma.plan.findUnique({
    where: { id: company.saasPlanId },
    select: { id: true, modules: true, active: true },
  });
  if (!plan?.id || plan.active === false) return null;

  return extractProfessionalLimitFromPlanModules(plan.modules);
}
