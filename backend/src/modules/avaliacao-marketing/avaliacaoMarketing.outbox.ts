import { prisma } from '../../infra/prisma';
import type { OutboxStatus } from '../whatsapp-outbox/whatsappOutbox.service';

/**
 * Grava no envio de campanha o estado da mensagem dele na fila do WhatsApp.
 * PENDING/SENDING não mexe no status: o tratador 'marketing' grava o final quando sair
 * (e pode já ter gravado, se o worker da fila foi mais rápido que quem enfileirou).
 */
export async function applyMarketingOutboxStatus(sendId: string, status: OutboxStatus, lastError: string | null, sentAt?: Date | null): Promise<void> {
  const data =
    status === 'SENT'
      ? { status: 'sent' as const, sentAt: sentAt ?? new Date(), lastError: null }
      : status === 'CANCELLED'
        ? { status: 'skipped' as const, lastError: lastError || 'cancelled' }
        : status === 'FAILED' || status === 'EXPIRED'
          ? { status: 'failed' as const, lastError: lastError || 'send_failed' }
          : {};
  await prisma.avaliacaoSend.update({ where: { id: sendId }, data: { ...data, provider: 'baileys' } });
}
