import { ensureAgendaCompany, SITE_KEY, UI_KEY } from './publicAgenda.catalog';
import { buildWeakEtag } from './publicAgenda.http';
import { prisma } from '../../infra/prisma';
import { getServiceSettings } from '../agenda-queue/agendaQueue.service';
import { normalizeUi } from './publicAgenda.ui';

/** Resposta de GET /api/public/agenda/:companyId/ui; também embutida no HTML do site público. */
export async function loadPublicUiPayload(companyId: string) {
  await ensureAgendaCompany(companyId);

  const [siteRow, uiRow, company] = await Promise.all([
    prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: SITE_KEY } },
      select: { configValue: true, updatedAt: true },
    }),
    prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: UI_KEY } },
      select: { configValue: true, updatedAt: true },
    }),
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true, segment: true } }),
  ]);

  const updatedAtCandidates = [siteRow?.updatedAt, uiRow?.updatedAt].filter(Boolean) as Date[];
  const updatedAt = updatedAtCandidates.length ? new Date(Math.max(...updatedAtCandidates.map((d) => d.getTime()))) : null;
  const { mode: serviceMode } = await getServiceSettings(companyId);
  const etag = buildWeakEtag(['public-agenda', companyId, UI_KEY, SITE_KEY, updatedAt ? updatedAt.getTime() : 0, serviceMode]);

  const ui = normalizeUi(siteRow?.configValue ?? uiRow?.configValue, company?.name ?? null);
  return { etag, body: { success: true, companyId, ui, profile: company?.segment ?? 'agenda', serviceMode, updatedAt } };
}
