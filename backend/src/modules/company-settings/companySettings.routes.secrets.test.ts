import { describe, expect, it, vi } from 'vitest';

vi.mock('../../infra/prisma', () => ({
  prisma: { companySetting: { findUnique: vi.fn(async () => ({ configValue: { apiKeys: ['gsk_legacy_plain'] } })), upsert: vi.fn() } },
}));
vi.mock('../../services/email.service', () => ({ default: {} }));
vi.mock('../../middlewares/auth', () => ({ authenticateToken: (_r: any, _s: any, n: any) => n() }));

import router from './companySettings.routes';

async function call(method: 'get' | 'put', key: string) {
  const layer = (router as any).stack.find((l: any) => l.route?.path === '/:settingKey' && l.route.methods[method]);
  const handler = layer.route.stack[0].handle;
  const req: any = { params: { settingKey: key }, user: { role: 'company_admin', companyId: 'c1' }, body: { value: { apiKeys: ['x'] } }, query: {}, headers: {} };
  const res: any = { statusCode: 200 };
  res.status = (s: number) => ((res.statusCode = s), res);
  res.json = (b: any) => ((res.body = b), res);
  await handler(req, res, (e: any) => { throw e; });
  return res;
}

describe('rota genérica não expõe nem grava segredos de IA', () => {
  for (const key of ['groq_settings', 'ai_settings']) {
    it(`GET ${key} bloqueado`, async () => {
      const res = await call('get', key);
      expect(res.statusCode).toBe(404);
      expect(JSON.stringify(res.body)).not.toContain('gsk_legacy_plain');
    });
    it(`PUT ${key} bloqueado`, async () => {
      expect((await call('put', key)).statusCode).toBe(404);
    });
  }
});
