import { beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';

vi.hoisted(() => {
  process.env.JWT_SECRET = 'company-secret';
  delete process.env.ADMIN_JWT_SECRET;
  process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://x';
});

const admins: Record<string, any> = {};
const companies: Record<string, any> = {};
vi.mock('../../infra/prisma', () => ({
  prisma: {
    superAdmin: {
      findUnique: vi.fn(async ({ where }: any) => Object.values(admins).find((a: any) => a.id === where.id || a.email === where.email) || null),
      update: vi.fn(async () => ({})),
    },
    company: { findUnique: vi.fn(async ({ where }: any) => companies[where.id] || null) },
  },
}));

import { adminLogin, requireSuperAdmin, signAdminToken } from './adminAuth';
import { authenticateToken } from '../../middlewares/auth';

function fakeRes() {
  const res: any = { statusCode: 200 };
  res.status = (s: number) => ((res.statusCode = s), res);
  res.json = (b: any) => ((res.body = b), res);
  return res;
}
async function runMw(mw: any, headers: Record<string, string>, url = '/api/admin/me') {
  const req: any = { headers, originalUrl: url, url };
  const res = fakeRes();
  let passed = false;
  await mw(req, res, () => { passed = true; });
  return { req, res, passed };
}

beforeEach(async () => {
  for (const k of Object.keys(admins)) delete admins[k];
  for (const k of Object.keys(companies)) delete companies[k];
  admins.a1 = { id: 'a1', email: 'root@x.com', password: await bcrypt.hash('senha-forte-1', 4), active: true, scope: 'full' };
});

describe('requireSuperAdmin', () => {
  it('token admin válido passa', async () => {
    const r = await runMw(requireSuperAdmin, { authorization: `Bearer ${signAdminToken({ id: 'a1', email: 'root@x.com' })}` });
    expect(r.passed).toBe(true);
    expect(r.req.admin).toEqual({ id: 'a1', email: 'root@x.com' });
  });
  it('token de empresa com role superadmin é recusado', async () => {
    const t = jwt.sign({ id: 'u1', role: 'superadmin', kind: 'superadmin' }, 'company-secret');
    const r = await runMw(requireSuperAdmin, { authorization: `Bearer ${t}` });
    expect(r.passed).toBe(false);
    expect(r.res.statusCode).toBe(401);
  });
  it('sem kind é recusado', async () => {
    const secret = 'company-secret:admin';
    const r = await runMw(requireSuperAdmin, { authorization: `Bearer ${jwt.sign({ id: 'a1' }, secret)}` });
    expect(r.res.statusCode).toBe(401);
  });
  it('admin inativo é recusado', async () => {
    admins.a1.active = false;
    const r = await runMw(requireSuperAdmin, { authorization: `Bearer ${signAdminToken({ id: 'a1', email: 'root@x.com' })}` });
    expect(r.res.statusCode).toBe(401);
  });
  it('token admin não vale no painel das empresas', async () => {
    const r = await runMw(authenticateToken, { authorization: `Bearer ${signAdminToken({ id: 'a1', email: 'root@x.com' })}` }, '/api/agenda/x');
    expect(r.passed).toBe(false);
    expect(r.res.statusCode).toBe(403);
  });
});

describe('adminLogin', () => {
  it('senha errada: 401 genérico', async () => {
    const res = fakeRes();
    await adminLogin({ body: { email: 'root@x.com', password: 'errada' } } as any, res);
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe('E-mail ou senha inválidos.');
  });
  it('e-mail inexistente: mesma mensagem', async () => {
    const res = fakeRes();
    await adminLogin({ body: { email: 'nao@x.com', password: 'senha-forte-1' } } as any, res);
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe('E-mail ou senha inválidos.');
  });
  it('ok devolve token que o middleware aceita', async () => {
    const res = fakeRes();
    await adminLogin({ body: { email: 'ROOT@x.com ', password: 'senha-forte-1' } } as any, res);
    expect(res.statusCode).toBe(200);
    const r = await runMw(requireSuperAdmin, { authorization: `Bearer ${res.body.token}` });
    expect(r.passed).toBe(true);
  });
});

describe('escopo do super admin', () => {
  it('conta installer não entra no admin', async () => {
    admins.a1.scope = 'installer';
    const res = fakeRes();
    await adminLogin({ body: { email: 'root@x.com', password: 'senha-forte-1' } } as any, res);
    expect(res.statusCode).toBe(401);
    const r = await runMw(requireSuperAdmin, { authorization: `Bearer ${signAdminToken({ id: 'a1', email: 'root@x.com' })}` });
    expect(r.res.statusCode).toBe(401);
  });
  it('ADMIN_JWT_SECRET igual ao JWT_SECRET é recusado', () => {
    process.env.ADMIN_JWT_SECRET = 'company-secret';
    try {
      expect(() => signAdminToken({ id: 'a1', email: 'root@x.com' })).toThrow();
    } finally {
      delete process.env.ADMIN_JWT_SECRET;
    }
  });
});

describe('empresa bloqueada', () => {
  it('não consegue pagar/usar cupom, mas lê o status da cobrança', async () => {
    companies.c1 = { metadata: {}, active: false };
    const t = jwt.sign({ id: 'u1', role: 'company_admin', companyId: 'c1' }, 'company-secret');
    const post: any = { headers: { authorization: `Bearer ${t}` }, originalUrl: '/api/billing/checkout', url: '/api/billing/checkout', method: 'POST' };
    const res = fakeRes();
    let passed = false;
    await authenticateToken(post, res, () => { passed = true; });
    expect(passed).toBe(false);
    expect(res.body.code).toBe('COMPANY_BLOCKED');
    const get: any = { ...post, method: 'GET', originalUrl: '/api/billing/status', url: '/api/billing/status' };
    let passedGet = false;
    await authenticateToken(get, fakeRes(), () => { passedGet = true; });
    expect(passedGet).toBe(true);
  });

  it('sessão aberta recebe 403 COMPANY_BLOCKED', async () => {
    companies.c1 = { metadata: {}, active: false };
    const t = jwt.sign({ id: 'u1', role: 'company_admin', companyId: 'c1' }, 'company-secret');
    const r = await runMw(authenticateToken, { authorization: `Bearer ${t}` }, '/api/agenda/x');
    expect(r.passed).toBe(false);
    expect(r.res.statusCode).toBe(403);
    expect(r.res.body.code).toBe('COMPANY_BLOCKED');
  });
});
