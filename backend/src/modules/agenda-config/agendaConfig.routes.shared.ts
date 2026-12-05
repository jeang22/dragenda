import { type AuthenticatedRequest } from '../../middlewares/auth';
import { prisma } from '../../infra/prisma';
import { isAgendaOrAvaliacaoSegment } from '../../utils/segment';
import { z } from 'zod';

export function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return companyId;
}
export function canWrite(role: string) {
  return [
    'admin',
    'company_admin',
    'clinic_admin',
    'super_admin',
    'superadmin',
    'master_admin',
    'franchise_admin',
  ].includes(role);
}
export async function ensureAgendaCompany(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, segment: true, active: true } });
  if (!company || !company.active) {
    const err = new Error('Empresa inválida.');
    (err as any).statusCode = 403;
    throw err;
  }
  const segment = String(company.segment || '').trim().toLowerCase();
  if (!isAgendaOrAvaliacaoSegment(segment)) {
    const err = new Error('Segmento inválido.');
    (err as any).statusCode = 403;
    throw err;
  }
}
export async function saveSettingValue(companyId: string, key: string, value: any) {
  const row = await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: key } },
    create: { companyId, settingKey: key, configValue: value as any },
    update: { configValue: value as any },
    select: { updatedAt: true },
  });
  return row.updatedAt;
}
export const anyArraySchema = z.array(z.unknown()).optional().default([]);
export const anyObjectSchema = z.record(z.string(), z.unknown()).optional().default({});
// ===== Review Campaigns (one active at a time) =====
export const createReviewCampaignSchema = z.object({
  name: z.string().trim().min(1).max(120),
  active: z.coerce.boolean().optional().default(true),
  reviewForm: z
    .object({
      // Novo: flags independentes. Mantém legado askServiceProfessional.
      askServiceProfessional: z.coerce.boolean().optional(),
      askService: z.coerce.boolean().optional(),
      askProfessional: z.coerce.boolean().optional(),
      questions: z
        .object({
          main: z.string().trim().max(240).optional().nullable(),
          service: z.string().trim().max(240).optional().nullable(),
          professional: z.string().trim().max(240).optional().nullable(),
        })
        .optional()
        .nullable(),
      googleReview: z
        .object({
          enabled: z.coerce.boolean().optional().default(false),
          minScore: z.coerce.number().int().min(0).max(10).optional().default(8),
          placeId: z.string().trim().max(220).optional().nullable(),
          url: z.string().trim().max(500).optional().nullable(),
        })
        .optional()
        .default({ enabled: false, minScore: 8 }),
    })
    .optional()
    .default({ askServiceProfessional: false, googleReview: { enabled: false, minScore: 8 } }),
});
export const updateReviewCampaignParamsSchema = z.object({
  id: z.string().trim().min(1),
});
export const updateReviewCampaignBodySchema = z
  .object({
    reviewForm: z
      .object({
        askServiceProfessional: z.coerce.boolean().optional(),
        askService: z.coerce.boolean().optional(),
        askProfessional: z.coerce.boolean().optional(),
        questions: z
          .object({
            main: z.string().trim().max(240).optional().nullable(),
            service: z.string().trim().max(240).optional().nullable(),
            professional: z.string().trim().max(240).optional().nullable(),
          })
          .optional()
          .nullable(),
        googleReview: z
          .object({
            enabled: z.coerce.boolean().optional(),
            minScore: z.coerce.number().int().min(0).max(10).optional(),
            placeId: z.string().trim().max(220).optional().nullable(),
            url: z.string().trim().max(500).optional().nullable(),
          })
          .optional()
          .nullable(),
      })
      .optional()
      .nullable(),
  })
  .strict();
export const activateReviewCampaignParamsSchema = z.object({
  id: z.string().trim().min(1),
});
export const upsertReviewLinkSchema = z.object({
  link: z.string().trim().max(300).optional().nullable(),
});
