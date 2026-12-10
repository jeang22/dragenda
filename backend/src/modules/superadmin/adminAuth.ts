import type { NextFunction, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';

import { env } from '../../config/env';
import { prisma } from '../../infra/prisma';

export type AdminRequest = Request & { admin?: { id: string; email: string } };

// Segredo próprio: token de empresa não abre o admin e token de admin não abre o painel das empresas.
function adminSecret() {
  return String(process.env.ADMIN_JWT_SECRET || '').trim() || `${env.jwtSecret}:admin`;
}

export function signAdminToken(admin: { id: string; email: string }): string {
  return jwt.sign({ sub: admin.id, email: admin.email, kind: 'superadmin' }, adminSecret(), { algorithm: 'HS256', expiresIn: '8h' });
}

export async function requireSuperAdmin(req: AdminRequest, res: Response, next: NextFunction) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const deny = () => res.status(401).json({ success: false, message: 'Sessão de administrador inválida.' });
  if (!token) return deny();
  try {
    const payload = jwt.verify(token, adminSecret(), { algorithms: ['HS256'] }) as any;
    if (payload?.kind !== 'superadmin' || !payload.sub) return deny();
    const admin = await prisma.superAdmin.findUnique({ where: { id: String(payload.sub) } });
    if (!admin?.active) return deny();
    req.admin = { id: admin.id, email: admin.email };
    return next();
  } catch {
    return deny();
  }
}

const DUMMY_HASH = '$2b$10$VPRHbnDgmehV5SGOPmeGs.9V6kLF5KkIBkC377EHMutDrNivkGVIW';

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

export async function adminLogin(req: Request, res: Response) {
  const fail = () => res.status(401).json({ success: false, message: 'E-mail ou senha inválidos.' });
  const parsed = loginSchema.safeParse(req.body ?? {});
  if (!parsed.success) return fail();
  const admin = await prisma.superAdmin.findUnique({ where: { email: parsed.data.email } });
  // Compara mesmo sem admin, para o tempo de resposta não revelar se o e-mail existe.
  const ok = await bcrypt.compare(parsed.data.password, admin?.password || DUMMY_HASH);
  if (!admin?.active || !ok) return fail();
  await prisma.superAdmin.update({ where: { id: admin.id }, data: { lastLogin: new Date() } }).catch(() => undefined);
  return res.json({ success: true, token: signAdminToken({ id: admin.id, email: admin.email }), admin: { email: admin.email } });
}
