import { isAgendaWhatsAppTokenLoggingEnabled, estimateTokensApprox } from './agendaWhatsAppAgent.promptCache';
import { appLogger } from '../../infra/logger';


export function createAgentLoggers({ phone, text }: { phone: string; text: string }) {
  const logIncoming = (companyId: string) => {
    appLogger.info('[agenda-whatsapp] inbound', {
      companyId,
      phone,
      text,
      at: new Date().toISOString(),
    });
  };

  const logOutgoing = (companyId: string, reply: string, mode: 'bot' | 'agent') => {
    appLogger.info('[agenda-whatsapp] outbound', {
      companyId,
      phone,
      reply,
      mode,
      at: new Date().toISOString(),
    });

    if (isAgendaWhatsAppTokenLoggingEnabled()) {
      appLogger.info('[agenda-whatsapp] tokens:outbound', {
        companyId,
        phone,
        chars: String(reply || '').length,
        tokensApprox: estimateTokensApprox(reply),
      });
    }
  };

  return { logIncoming, logOutgoing };
}
