import { refreshExpiringInstagramTokensTick } from '../modules/instagram/instagram.connect';
import cron from 'node-cron';
import { runSaasBillingRenewalsTick } from './saas-billing-renewal.service';
import { runAgendaWhatsAppBotFollowUpsTick, runAgendaWhatsAppRemindersTick } from '../modules/agenda-whatsapp-automation/agendaWhatsAppAutomation.service';
import { runAgendaWaitlistOffersTick } from '../modules/agenda-waitlist/agendaWaitlistOffers.service';
import { confirmPaidPendingBookingsTick, expirePendingAgendaPaymentsTick } from '../modules/public-agenda/agendaPendingPaymentExpiry.service';
import { remindPendingManualDepositsTick } from '../modules/agenda-quotes/agendaQuotes.deposit';
import { runAvaliacaoMarketingSendTick } from '../modules/avaliacao-marketing/avaliacaoMarketing.worker';
import { appLogger } from '../infra/logger';
import '../modules/whatsapp-outbox/whatsappOutbox.handlers';
import { runWhatsAppOutboxTick } from '../modules/whatsapp-outbox/whatsappOutbox.worker';
import { runWeakDayTick } from '../modules/agenda-weak-day/weakDay.service';
import { APP_TIMEZONE } from '../config/timezone';

const runningLocks: Record<string, boolean> = {
  agendaWhatsApp: false,
  agendaWaitlistOffers: false,
  agendaPendingPayments: false,
  marketingSend: false,
  saasBillingRenewals: false,
  whatsappOutbox: false,
  weakDay: false,
};

async function runWithLock(key: keyof typeof runningLocks, fn: () => Promise<void>) {
  if (runningLocks[key]) return;
  runningLocks[key] = true;
  try {
    await fn();
  } finally {
    runningLocks[key] = false;
  }
}

/**
 * Agenda tarefas automáticas do sistema
 */
export function initScheduledTasks() {
  // Agenda: lembretes WhatsApp e follow-ups do bot (a cada minuto)
  cron.schedule('* * * * *', async () => {
    await runWithLock('agendaWhatsApp', async () => {
      await runAgendaWhatsAppRemindersTick();
      await runAgendaWhatsAppBotFollowUpsTick();
    });
  });

  // Agenda: fila de espera (expirar oferta e reofertar) (a cada minuto)
  cron.schedule('* * * * *', async () => {
    await runWithLock('agendaWaitlistOffers', async () => {
      await runAgendaWaitlistOffersTick();
    });
  });

  // Agenda: expirar agendamentos pendentes de pagamento (a cada minuto)
  cron.schedule('* * * * *', async () => {
    await runWithLock('agendaPendingPayments', async () => {
      try {
        // Confirma o que já foi pago antes de expirar o resto.
        await confirmPaidPendingBookingsTick();
        await expirePendingAgendaPaymentsTick();
      } catch (error) {
        appLogger.warn('[CRON] agenda pending payments expiry failed', error);
      }
    });
  });

  // Instagram: renova tokens que vencem em até 10 dias (diário)
  cron.schedule('40 4 * * *', async () => {
    await runWithLock('instagramTokenRefresh', async () => {
      try {
        await refreshExpiringInstagramTokensTick();
      } catch (error) {
        appLogger.warn('[CRON] instagram token refresh failed', error);
      }
    });
  });

  // Orçamentos: lembra o dono do sinal manual parado há mais de 24h (de hora em hora)
  cron.schedule('17 * * * *', async () => {
    await runWithLock('agendaQuoteDepositReminders', async () => {
      try {
        await remindPendingManualDepositsTick();
      } catch (error) {
        appLogger.warn('[CRON] quote deposit reminders failed', error);
      }
    });
  });

  // Marketing: fila de envios de campanhas (a cada minuto)
  cron.schedule('* * * * *', async () => {
    await runWithLock('marketingSend', async () => {
      await runAvaliacaoMarketingSendTick({ limit: 30 });
    });
  });

  // SaaS Billing: gerar cobrança automática (PIX) perto do vencimento (diário 06:00)
  cron.schedule('0 6 * * *', async () => {
    await runWithLock('saasBillingRenewals', async () => {
      try {
        await runSaasBillingRenewalsTick();
      } catch (error) {
        appLogger.warn('[CRON] saas billing renewals failed', error);
      }
    });
  });

  // Agenda: dia fraco — sugere desconto para D+1..D+7 (diário 07:00 no fuso do app)
  cron.schedule('0 7 * * *', async () => {
    await runWithLock('weakDay', async () => {
      try {
        await runWeakDayTick();
      } catch (error) {
        appLogger.warn('[CRON] weak day tick failed', error);
      }
    });
  }, { timezone: APP_TIMEZONE });

  // WhatsApp: fila de saída por barbearia (a cada 2s). O tick só dispara; cada barbearia envia em paralelo.
  setInterval(() => {
    void runWithLock('whatsappOutbox', async () => {
      try {
        await runWhatsAppOutboxTick();
      } catch (error) {
        appLogger.warn('[CRON] whatsapp outbox tick failed', error);
      }
    });
  }, 2000);

  appLogger.log('[CRON] ✅ Tarefas agendadas iniciadas:');
  appLogger.log('[CRON]   - Agenda WhatsApp: lembretes e follow-ups (a cada minuto)');
  appLogger.log('[CRON]   - Agenda Waitlist: expirar/reofertar (a cada minuto)');
  appLogger.log('[CRON]   - Agenda Payments: expirar pendentes (a cada minuto)');
  appLogger.log('[CRON]   - Marketing: fila de envios (a cada minuto)');
  appLogger.log('[CRON]   - SaaS Billing: cobranças automáticas (diário às 06:00)');
  appLogger.log('[CRON]   - WhatsApp Outbox: fila de envio (a cada 2s)');
  appLogger.log('[CRON]   - Agenda: dia fraco (diário às 07:00)');
}
