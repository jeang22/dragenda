import { getDbPool } from '../../database';
import { prisma } from '../../infra/prisma';
import { isCompanyAdminRole } from '../../utils/roles';
import { getTotemPresenceByCompany } from '../totem-presence/totemPresence.service';
import { TotemListScope } from './devices.service.types';

export async function getTotemLifecycleReport(params: {
  companyId: string;
  from?: Date;
  to?: Date;
}) {
  const now = new Date();
  const from = params.from || new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  const to = params.to || now;

  try {
    const pool = getDbPool();
    const r = await pool.query(
      `SELECT id, company_id, totem_id, kind, at, user_id, user_name, role, request_ip, payload
       FROM totem_lifecycle_events
       WHERE company_id = $1 AND at >= $2 AND at <= $3
       ORDER BY at DESC`,
      [params.companyId, from.toISOString(), to.toISOString()]
    );
    return {
      companyId: params.companyId,
      from: from.toISOString(),
      to: to.toISOString(),
      events: (r.rows || []).map((row: any) => ({
        id: String(row.id),
        totemId: String(row.totem_id),
        kind: String(row.kind),
        at: row.at ? new Date(row.at).toISOString() : null,
        userId: row.user_id ?? null,
        userName: row.user_name ?? null,
        role: row.role ?? null,
        ip: row.request_ip ?? null,
        payload: row.payload ?? null,
      })),
    };
  } catch {
    return {
      companyId: params.companyId,
      from: from.toISOString(),
      to: to.toISOString(),
      events: [],
    };
  }
}
/**
 * Gera slug automático baseado no número de totems existentes
 */
export async function generateAutoSlug(companyId: string): Promise<string> {
  const totems = await prisma.totem.findMany({
    where: { companyId },
    select: { slug: true },
  });

  const totemNumbers = totems
    .map(t => t.slug)
    .filter((slug): slug is string => slug !== null && /^totem\d+$/.test(slug))
    .map(slug => parseInt(slug.replace('totem', ''), 10))
    .filter(n => !isNaN(n));

  const nextNumber = totemNumbers.length > 0 ? Math.max(...totemNumbers) + 1 : 1;
  return `totem${nextNumber}`;
}
/**
 * Lista todos os totems de uma empresa
 */
export async function listTotems(scopeOrCompanyId: string | TotemListScope) {
  const scope: TotemListScope =
    typeof scopeOrCompanyId === 'string' ? { companyId: scopeOrCompanyId } : scopeOrCompanyId;
  const companyId = scope.companyId;
  const canSeeAllCompanyTotems = isCompanyAdminRole(scope.role);

  const totems = await prisma.totem.findMany({
    where: {
      companyId,
      ...(!canSeeAllCompanyTotems && scope.ownerUserId
        ? { ownerUserId: scope.ownerUserId }
        : {}),
    },
    include: {
      config: true,
      pages: {
        where: { active: true },
        orderBy: { order: 'asc' },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  // Presence/telemetria (opcional): adiciona lastSeen e mídia/campanha atual sem quebrar compat.
  let presenceMap: Map<string, any> | null = null;
  try {
    presenceMap = await getTotemPresenceByCompany(prisma, companyId);
  } catch {
    presenceMap = null;
  }

  return totems.map((t: any) => {
    const p = presenceMap?.get(String(t.id));
    return {
      ...t,
      lastSeenAt: p?.last_seen_at ?? null,
      screenOn: p?.screen_on ?? null,
      activeCampaignId: p?.active_campaign_id ?? null,
      activeCampaignName: p?.active_campaign_name ?? null,
      activeMediaUrl: p?.active_media_url ?? null,
      activeMediaType: p?.active_media_type ?? null,
      presenceAppVersion: p?.app_version ?? null,
      presenceSegment: p?.segment ?? null,
    };
  });
}
/**
 * Obtém estatísticas dos totems
 */
export async function getTotemStats(companyId: string) {
  const [total, online, offline, maintenance] = await Promise.all([
    prisma.totem.count({ where: { companyId } }),
    prisma.totem.count({ where: { companyId, status: 'online' } }),
    prisma.totem.count({ where: { companyId, status: 'offline' } }),
    prisma.totem.count({ where: { companyId, status: 'maintenance' } }),
  ]);

  return {
    total,
    online,
    offline,
    maintenance,
  };
}
