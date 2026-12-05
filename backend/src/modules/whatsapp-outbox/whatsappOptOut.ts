import { prisma } from '../../infra/prisma';
import { normalizeOutboxPhone } from './whatsappOutbox.policy';

export { isOptOutText } from './whatsappOptOut.text';

export const OPT_OUT_REPLY =
  'Pronto, você não vai mais receber mensagens promocionais. Lembretes dos seus agendamentos continuam chegando.';

export async function markOptOut(companyId: string, phone: string): Promise<void> {
  const p = normalizeOutboxPhone(phone);
  if (!companyId || !p) return;
  await prisma.whatsAppOptOut.upsert({
    where: { companyId_phone: { companyId, phone: p } },
    create: { companyId, phone: p },
    update: {},
    select: { id: true },
  });
}

export async function isOptedOut(companyId: string, phone: string): Promise<boolean> {
  const p = normalizeOutboxPhone(phone);
  if (!companyId || !p) return false;
  const row = await prisma.whatsAppOptOut.findUnique({ where: { companyId_phone: { companyId, phone: p } }, select: { id: true } });
  return !!row;
}
