import { beforeEach, describe, expect, it, vi } from 'vitest';

const appendInboxMessage = vi.fn(async (_: any) => undefined);
const handleAgent = vi.fn(async (_: any) => ({ handled: true, reply: 'agente' }));
const loadState = vi.fn(async (..._: any[]): Promise<any> => null);

vi.mock('../agenda-whatsapp-inbox/agendaWhatsAppInbox.service', () => ({
  appendInboxMessage: (x: any) => appendInboxMessage(x),
  upsertInboxConversation: vi.fn(async () => undefined),
}));
vi.mock('../agenda-whatsapp-agent/agendaWhatsAppAgent.service', () => ({
  handleAgendaWhatsAppIncomingMessage: (x: any) => handleAgent(x),
}));
vi.mock('../agenda-whatsapp-agent/agendaWhatsAppAgent.state', async (orig) => ({
  ...(await orig<any>()),
  loadState: (...a: any[]) => loadState(...a),
}));
vi.mock('../whatsapp-outbox/whatsappOptOut', () => ({
  isOptOutText: () => false,
  markOptOut: vi.fn(),
  OPT_OUT_REPLY: 'x',
}));

import { dispatchWhatsAppInboundMessage } from './whatsappInboundDispatcher.service';

beforeEach(() => {
  appendInboxMessage.mockClear();
  handleAgent.mockClear();
  loadState.mockReset();
  loadState.mockResolvedValue(null);
});

describe('dispatchWhatsAppInboundMessage com mídia sem texto', () => {
  it('áudio: registra no inbox e pede texto, sem chamar o agente', async () => {
    const r = await dispatchWhatsAppInboundMessage({ companyId: 'c', phone: '5585999990000', text: '', media: 'audio' });
    expect(r.reply).toMatch(/áudio/i);
    expect(handleAgent).not.toHaveBeenCalled();
    expect(appendInboxMessage.mock.calls[0][0]).toMatchObject({ direction: 'in', text: '[áudio]' });
    expect(appendInboxMessage.mock.calls[1][0]).toMatchObject({ direction: 'out', text: r.reply });
  });

  it('foto: responde pedindo descrição', async () => {
    const r = await dispatchWhatsAppInboundMessage({ companyId: 'c', phone: '5585999990000', text: '', media: 'image' });
    expect(r.reply).toMatch(/imagem/i);
    expect(appendInboxMessage.mock.calls[0][0]).toMatchObject({ text: '[imagem]' });
  });

  it('em atendimento humano: registra mas não responde', async () => {
    loadState.mockResolvedValue({
      step: 'handoff',
      data: { handoffPausedUntil: new Date(Date.now() + 60_000).toISOString() },
      lastUpdatedAt: new Date().toISOString(),
    });
    const r = await dispatchWhatsAppInboundMessage({ companyId: 'c', phone: '5585999990000', text: '', media: 'audio' });
    expect(r.reply).toBe('');
    expect(appendInboxMessage).toHaveBeenCalledTimes(1);
  });

  it('texto segue para o agente', async () => {
    const r = await dispatchWhatsAppInboundMessage({ companyId: 'c', phone: '5585999990000', text: 'oi' });
    expect(handleAgent).toHaveBeenCalled();
    expect(r.reply).toBe('agente');
  });
});
