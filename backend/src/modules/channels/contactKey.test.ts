import { describe, expect, it } from 'vitest';
import { channelOfKey, contactKeyOrDigits, igsidFromKey, instagramKey, isInstagramKey } from './contactKey';
import { buildPhoneCandidates, normalizePhone } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.data';

describe('contactKey', () => {
  it('builds and reads instagram keys', () => {
    expect(instagramKey('178')).toBe('ig:178');
    expect(igsidFromKey('ig:178')).toBe('178');
    expect(igsidFromKey('5511999')).toBeNull();
    expect(isInstagramKey('ig:178')).toBe(true);
    expect(isInstagramKey('5511999')).toBe(false);
  });

  it('keeps ig keys and digit-normalizes phones', () => {
    expect(contactKeyOrDigits('ig:178')).toBe('ig:178');
    expect(contactKeyOrDigits('+55 (11) 9999-0000')).toBe('551199990000');
  });

  it('maps keys to channel', () => {
    expect(channelOfKey('ig:1')).toBe('instagram');
    expect(channelOfKey('5511999990000')).toBe('whatsapp');
  });

  it('agent phone helpers leave ig keys alone', () => {
    expect(normalizePhone('ig:178')).toBe('ig:178');
    expect(buildPhoneCandidates('ig:178')).toEqual([]);
  });
});

describe('WhatsApp senders refuse instagram keys', () => {
  it('outbox phone normalization rejects ig keys', async () => {
    const { normalizeOutboxPhone } = await import('../whatsapp-outbox/whatsappOutbox.policy');
    expect(normalizeOutboxPhone('ig:17841400000000000')).toBeNull();
    expect(normalizeOutboxPhone('11987654321')).toBe('5511987654321');
  });

  it('JID normalization throws on ig keys', async () => {
    const { normalizePhoneToJid } = await import('../whatsapp/whatsapp.manager.shared');
    expect(() => normalizePhoneToJid('ig:17841400000000000')).toThrow(/Instagram/);
  });
});
