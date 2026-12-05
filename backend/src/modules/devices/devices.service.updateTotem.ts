import { getDbPool } from '../../database';
import { prisma } from '../../infra/prisma';
import { getTotemPresenceByTotemId } from '../totem-presence/totemPresence.service';
import { invalidateTotemBootstrapCache } from '../totems/bootstrapCache';
import { MidiasPricingModel, UpdateTotemDTO } from './devices.service.types';

export function httpError(statusCode: number, message: string) {
  const err = new Error(message) as Error & { statusCode?: number };
  err.statusCode = statusCode;
  return err;
}
export function generateActivationCode(length: number = 6) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}
export async function tryInsertTotemLifecycleEvent(params: {
  companyId: string;
  totemId: string;
  kind: 'created' | 'deleted';
  at?: Date;
  actor?: { userId?: string; userName?: string; role?: string; ip?: string };
  payload?: any;
}) {
  try {
    const pool = getDbPool();
    await pool.query(
      `INSERT INTO totem_lifecycle_events
        (company_id, totem_id, kind, at, user_id, user_name, role, request_ip, payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        params.companyId,
        params.totemId,
        params.kind,
        (params.at || new Date()).toISOString(),
        params.actor?.userId || null,
        params.actor?.userName || null,
        params.actor?.role || null,
        params.actor?.ip || null,
        params.payload ? JSON.stringify(params.payload) : null,
      ]
    );
  } catch {
    // tabela pode não existir ainda, ou DB não inicializado em alguns contextos
  }
}
export function extractMidiasPricingFromPlanModules(modules: any): null | { model: MidiasPricingModel; totemLimit: number | null } {
  try {
    if (!modules || typeof modules !== 'object' || Array.isArray(modules)) return null;
    const mp = (modules as any).midiasPricing;
    if (!mp || typeof mp !== 'object') return null;
    const modelRaw = String((mp as any).model || '').trim().toUpperCase();
    const model: MidiasPricingModel = modelRaw === 'AVULSO' ? 'AVULSO' : modelRaw === 'TRIAL' ? 'TRIAL' : 'COMBO';
    const tlRaw = (mp as any).totemLimit;
    const totemLimit = tlRaw === null || tlRaw === undefined || String(tlRaw).trim() === '' ? null : Math.max(1, Math.floor(Number(tlRaw)));
    return { model, totemLimit: Number.isFinite(totemLimit as any) ? (totemLimit as any) : null };
  } catch {
    return null;
  }
}
export async function enforceMidiasTotemLimitOnCreate(companyId: string) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, segment: true, saasPlanId: true },
  });

  if (!company) return;
  if (String(company.segment || '').toLowerCase() !== 'midias') return;

  // Sem plano selecionado: não aplica limite aqui (o billing middleware pode bloquear o acesso geral).
  if (!company.saasPlanId) return;

  const plan = await prisma.plan.findUnique({
    where: { id: company.saasPlanId },
    select: { id: true, userLimit: true, modules: true },
  });

  if (!plan) return;

  const pricing = extractMidiasPricingFromPlanModules(plan.modules as any);
  const model = pricing?.model || 'COMBO';
  if (model === 'AVULSO') return;

  const limitFromModules = pricing?.totemLimit ?? null;
  const limitFromPlan = plan.userLimit != null ? Math.max(1, Math.floor(Number(plan.userLimit))) : null;
  const limit = limitFromModules ?? limitFromPlan;
  if (!limit) return;

  const currentCount = await prisma.totem.count({ where: { companyId } });
  if (currentCount >= limit) {
    throw httpError(403, `Limite de totens do seu plano atingido (${limit}).`);
  }
}
/**
 * Busca um totem específico
 */
export async function getTotem(id: string, companyId: string) {
  const totem = await prisma.totem.findFirst({
    where: { id, companyId },
    include: {
      config: true,
      pages: {
        orderBy: { order: 'asc' },
      },
    },
  });

  if (!totem) {
    throw httpError(404, 'Totem não encontrado');
  }

  let presence: any = null;
  try {
    presence = await getTotemPresenceByTotemId(prisma, String(totem.id));
  } catch {
    presence = null;
  }

  return {
    ...(totem as any),
    lastSeenAt: presence?.last_seen_at ?? null,
    screenOn: presence?.screen_on ?? null,
    activeCampaignId: presence?.active_campaign_id ?? null,
    activeCampaignName: presence?.active_campaign_name ?? null,
    activeMediaUrl: presence?.active_media_url ?? null,
    activeMediaType: presence?.active_media_type ?? null,
    presenceAppVersion: presence?.app_version ?? null,
    presenceSegment: presence?.segment ?? null,
  };
}
/**
 * Reseta o código de ativação do totem.
 * Regra: o código não expira; só muda quando o master_admin pedir.
 * Observação: ao mudar o código, qualquer sessão PWA existente será invalidada (o token amarra activationCode).
 */
export async function resetTotemActivationCode(id: string, companyId: string) {
  const totem = await prisma.totem.findFirst({ where: { id, companyId }, select: { id: true } });
  if (!totem) throw httpError(404, 'Totem não encontrado');

  // Tenta evitar colisões triviais mantendo o formato atual.
  let nextCode = generateActivationCode();
  for (let i = 0; i < 5; i++) {
    const exists = await prisma.totem.findFirst({ where: { companyId, activationCode: nextCode }, select: { id: true } });
    if (!exists) break;
    nextCode = generateActivationCode();
  }

  const updated = await prisma.totem.update({
    where: { id },
    data: { activationCode: nextCode, lastUpdate: new Date() },
    include: {
      config: true,
      pages: { where: { active: true }, orderBy: { order: 'asc' } },
    },
  });

  try {
    await invalidateTotemBootstrapCache(String(id));
  } catch {
    // ignore
  }

  return updated;
}
/**
 * Desvincula o dispositivo do totem.
 * Regra: permitido para admin da empresa (company_admin) e master_admin.
 * Observação: após desvincular, o próximo deviceId que fizer bind passa a ser o novo vínculo.
 */
export async function unbindTotemDevice(id: string, companyId: string) {
  const totem = await prisma.totem.findFirst({ where: { id, companyId }, select: { id: true } });
  if (!totem) throw httpError(404, 'Totem não encontrado');

  const updated = await prisma.totem.update({
    where: { id },
    data: { deviceId: null, lastUpdate: new Date() },
    include: {
      config: true,
      pages: { where: { active: true }, orderBy: { order: 'asc' } },
    },
  });

  try {
    await invalidateTotemBootstrapCache(String(id));
  } catch {
    // ignore
  }

  return updated;
}
/**
 * Atualiza um totem
 */
export async function updateTotem(id: string, companyId: string, data: UpdateTotemDTO) {
  // Verificar se totem existe e pertence à empresa
  await getTotem(id, companyId);

  // Se está alterando slug, verificar se não está em uso
  if (data.slug) {
    const existingSlug = await prisma.totem.findFirst({
      where: {
        companyId,
        slug: data.slug,
        id: { not: id },
      },
    });

    if (existingSlug) {
      throw httpError(409, 'Slug já está em uso. Por favor, escolha outro identificador.');
    }
  }

  // Se está alterando deviceId, verificar se não está em uso
  if (data.deviceId) {
    const existing = await prisma.totem.findFirst({
      where: {
        deviceId: data.deviceId,
        id: { not: id },
      },
    });

    if (existing) {
      throw httpError(409, 'Device ID já está em uso');
    }
  }

  // Segurança: não permitir que activationCode seja apagado/invalidado por acidente.
  // Só atualiza se vier um valor válido (mesmo formato gerado pelo sistema).
  const rawActivationCode = typeof data.activationCode === 'string' ? data.activationCode.trim().toUpperCase() : '';
  const activationCodeIsValid = !!rawActivationCode && /^[A-Z23456789]{4,12}$/.test(rawActivationCode);
  const { activationCode: _ignoredActivationCode, ...rest } = data as any;

  const totem = await prisma.totem.update({
    where: { id },
    data: {
      ...rest,
      ...(activationCodeIsValid ? { activationCode: rawActivationCode } : {}),
      lastUpdate: new Date(),
    },
    include: {
      config: true,
      pages: true,
    },
  });

  await invalidateTotemBootstrapCache(id, companyId);

  return totem;
}
/**
 * Remove um totem
 */
export async function deleteTotem(
  id: string,
  companyId: string,
  actor?: {
    userId?: string;
    userName?: string;
    role?: string;
    ip?: string;
  }
) {
  // Verificar se totem existe e pertence à empresa
  const snapshot = await getTotem(id, companyId);

  await tryInsertTotemLifecycleEvent({
    companyId,
    totemId: String(id),
    kind: 'deleted',
    at: new Date(),
    actor,
    payload: {
      createdAt: (snapshot as any).createdAt ? new Date((snapshot as any).createdAt).toISOString() : null,
      name: (snapshot as any).name ?? null,
      slug: (snapshot as any).slug ?? null,
      location: (snapshot as any).location ?? null,
      deviceId: (snapshot as any).deviceId ?? null,
    },
  });

  await prisma.totem.delete({
    where: { id },
  });

  return { message: 'Totem removido com sucesso' };
}
/**
 * Atualiza o status de um totem
 */
export async function updateTotemStatus(id: string, companyId: string, status: 'online' | 'offline' | 'maintenance') {
  await getTotem(id, companyId);

  const totem = await prisma.totem.update({
    where: { id },
    data: {
      status,
      lastUpdate: new Date(),
    },
  });

  await invalidateTotemBootstrapCache(id, companyId);

  return totem;
}
