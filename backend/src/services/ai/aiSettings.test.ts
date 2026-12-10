import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.SETTINGS_ENCRYPTION_KEY = 'test-key';

let stored: any = null;
vi.mock('../../infra/prisma', () => ({
  prisma: {
    companySetting: {
      findUnique: vi.fn(async () => (stored ? { configValue: stored } : null)),
      upsert: vi.fn(async ({ create }: any) => {
        stored = create.configValue;
        return {};
      }),
    },
  },
}));

import { loadAiSettings, maskKey, saveAiSettings } from './aiSettings';

beforeEach(() => {
  stored = null;
});

describe('aiSettings', () => {
  it('sem registro: provider none', async () => {
    expect(await loadAiSettings('c1')).toEqual({ provider: 'none', apiKeys: [], configured: false });
  });

  it('grava cifrado e lê aberto', async () => {
    await saveAiSettings('c1', { provider: 'groq', apiKeys: ['gsk_aaaa1111', 'gsk_bbbb2222'] });
    expect(JSON.stringify(stored)).not.toContain('gsk_');
    expect(await loadAiSettings('c1')).toEqual({ provider: 'groq', apiKeys: ['gsk_aaaa1111', 'gsk_bbbb2222'], configured: true });
  });

  it('chave mascarada reaproveita a antiga com os mesmos 4 finais', async () => {
    await saveAiSettings('c1', { provider: 'groq', apiKeys: ['gsk_aaaa1111', 'gsk_bbbb2222'] });
    await saveAiSettings('c1', { provider: 'gemini', apiKeys: [maskKey('gsk_bbbb2222'), 'AIza_new9999'] });
    expect(await loadAiSettings('c1')).toEqual({ provider: 'gemini', apiKeys: ['gsk_bbbb2222', 'AIza_new9999'], configured: true });
  });

  it('máscara desconhecida é descartada', async () => {
    await saveAiSettings('c1', { provider: 'groq', apiKeys: ['••••zzzz'] });
    expect((await loadAiSettings('c1')).apiKeys).toEqual([]);
  });

  it('maskKey mostra só os 4 últimos', () => {
    expect(maskKey('gsk_abcdef1234')).toBe('••••1234');
  });

  it('chaves com mesmo final: máscara casa pela posição', async () => {
    await saveAiSettings('c1', { provider: 'groq', apiKeys: ['gsk_aaaa1111', 'gsk_bbbb1111'] });
    await saveAiSettings('c1', { provider: 'groq', apiKeys: ['••••1111', '••••1111'] });
    expect((await loadAiSettings('c1')).apiKeys).toEqual(['gsk_aaaa1111', 'gsk_bbbb1111']);
  });
});
