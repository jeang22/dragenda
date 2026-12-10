import { describe, expect, it } from 'vitest';
import { clearAgendaWhatsAppConversationState, loadState, saveState } from './agendaWhatsAppAgent.state';
import { normalizePhone } from './agendaWhatsAppAgent.data';

describe('clearAgendaWhatsAppConversationState', () => {
  it('limpa o estado salvo pelo agente mesmo com o telefone da conversa vindo com 55', async () => {
    const companyId = 'state-test';
    const agentPhone = normalizePhone('558591212124'); // agente salva sem o 55
    await saveState(companyId, agentPhone, { step: 'handoff', data: {} } as any);

    await clearAgendaWhatsAppConversationState(companyId, '558591212124');

    expect(await loadState(companyId, agentPhone)).toBeNull();
  });
});
