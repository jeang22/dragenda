import { getAgendaWhatsAppAgentPromptForIntent, isAgendaWhatsAppTokenLoggingEnabled, estimateTokensApprox } from './agendaWhatsAppAgent.promptCache';
import { appLogger } from '../../infra/logger';

export async function logPromptStats({ companyId, promptIntent, hasBooking, thirdParty, text, phone }: { companyId: string; promptIntent: import("./agendaWhatsAppAgent.types").PromptIntent; hasBooking: boolean; thirdParty: boolean; text: string; phone: string }) {
  const promptForLog = await getAgendaWhatsAppAgentPromptForIntent({
    companyId,
    intent: promptIntent,
    hasBooking,
    thirdParty,
  });

  if (isAgendaWhatsAppTokenLoggingEnabled()) {
    const promptChars = String(promptForLog || '').length;
    const promptTokensApprox = estimateTokensApprox(promptForLog);
    const userChars = String(text || '').length;
    const userTokensApprox = estimateTokensApprox(text);

    appLogger.info('[agenda-whatsapp] tokens:prompt', {
      companyId,
      phone,
      intent: promptIntent,
      promptChars,
      promptTokensApprox,
      userChars,
      userTokensApprox,
    });

    appLogger.info('[agenda-whatsapp] tokens:ia_request', {
      companyId,
      phone,
      intent: promptIntent,
      promptTokensApprox,
      userTokensApprox,
      totalTokensApprox: promptTokensApprox + userTokensApprox,
      at: new Date().toISOString(),
    });
  }
}
