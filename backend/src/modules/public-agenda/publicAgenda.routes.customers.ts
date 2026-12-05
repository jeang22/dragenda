import type { Router } from 'express';
import { publicAuthLimiter, publicAuthIdentifierLimiter, publicAgendaWriteLimiter } from './publicAgenda.http';
import { ensureAgendaCompany } from './publicAgenda.catalog';
import { registerCustomerSchema, signCustomerToken, loginCustomerSchema, getCustomerFromRequest, normalizeProfiles, profileCreateSchema, CustomerProfile } from './publicAgenda.customer';
import { normalizeEmail, normalizePhone, normalizeBirthDate } from './publicAgenda.format';
import { prisma } from '../../infra/prisma';
import bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';

export function registerCustomerRoutes(router: Router) {
// POST /api/public/agenda/:companyId/customers/register
router.post('/agenda/:companyId/customers/register', publicAuthLimiter, publicAuthIdentifierLimiter, async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const payload = registerCustomerSchema.parse(req.body ?? {});
    const emailNorm = normalizeEmail(payload.email);
    const phoneNorm = normalizePhone(payload.phone);
    if (!emailNorm || !phoneNorm) {
      return res.status(400).json({ success: false, message: 'Email ou WhatsApp inválido.' });
    }

    const existing = await prisma.customer.findFirst({
      where: {
        companyId,
        OR: [{ emailNorm }, { phoneNorm }],
      },
      select: { id: true },
    });

    if (existing) {
      return res.status(409).json({ success: false, message: 'Cliente já cadastrado.' });
    }

    const passwordHash = await bcrypt.hash(payload.password, 10);

    const birthDate = normalizeBirthDate(payload.birthDate);
    const customer = await prisma.customer.create({
      data: {
        name: payload.name,
        phone: payload.phone,
        phoneNorm,
        email: payload.email,
        emailNorm,
        passwordHash,
        companyId,
        details: birthDate ? ({ birthDate } as any) : undefined,
      },
      select: { id: true, name: true, phone: true, email: true, details: true },
    });

    const token = signCustomerToken({ customerId: customer.id, companyId });
    const safeCustomer = {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      birthDate: (customer as any)?.details?.birthDate || null,
    };
    return res.status(201).json({ success: true, token, customer: safeCustomer });
  } catch (error) {
    next(error);
  }
});
// POST /api/public/agenda/:companyId/customers/login
router.post('/agenda/:companyId/customers/login', publicAuthLimiter, publicAuthIdentifierLimiter, async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const payload = loginCustomerSchema.parse(req.body ?? {});
    const identifier = String(payload.identifier || '').trim();
    const emailNorm = identifier.includes('@') ? normalizeEmail(identifier) : null;
    const phoneNorm = !emailNorm ? normalizePhone(identifier) : null;

    const customer = await prisma.customer.findFirst({
      where: {
        companyId,
        OR: [
          emailNorm ? { emailNorm } : undefined,
          phoneNorm ? { phoneNorm } : undefined,
        ].filter(Boolean) as any,
      },
      select: { id: true, name: true, phone: true, email: true, passwordHash: true, active: true, details: true },
    });

    if (!customer || customer.active === false || !customer.passwordHash) {
      return res.status(401).json({ success: false, message: 'Credenciais inválidas.' });
    }

    const ok = await bcrypt.compare(payload.password, customer.passwordHash);
    if (!ok) {
      return res.status(401).json({ success: false, message: 'Credenciais inválidas.' });
    }

    const token = signCustomerToken({ customerId: customer.id, companyId });
    const safeCustomer = {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      birthDate: (customer as any)?.details?.birthDate || null,
    };
    return res.json({ success: true, token, customer: safeCustomer });
  } catch (error) {
    next(error);
  }
});
// GET /api/public/agenda/:companyId/customers/me
router.get('/agenda/:companyId/customers/me', async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) return res.status(401).json({ success: false, message: 'Não autenticado.' });

    return res.json({
      success: true,
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        birthDate: (customer as any)?.details?.birthDate || null,
      },
    });
  } catch (error) {
    next(error);
  }
});
// GET /api/public/agenda/:companyId/customers/profiles
router.get('/agenda/:companyId/customers/profiles', async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) return res.status(401).json({ success: false, message: 'Não autenticado.' });

    const details = (customer as any)?.details && typeof (customer as any).details === 'object' ? (customer as any).details : {};
    const profiles = normalizeProfiles(details?.profiles);
    const self = {
      id: 'self',
      name: customer.name,
      birthDate: details?.birthDate ? normalizeBirthDate(details.birthDate) : null,
    };

    return res.json({
      success: true,
      profiles: [self, ...profiles],
    });
  } catch (error) {
    next(error);
  }
});
// POST /api/public/agenda/:companyId/customers/profiles
router.post('/agenda/:companyId/customers/profiles', publicAgendaWriteLimiter, async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) return res.status(401).json({ success: false, message: 'Não autenticado.' });

    const payload = profileCreateSchema.parse(req.body ?? {});
    const id = randomUUID();
    const birthDate = normalizeBirthDate(payload.birthDate);
    const createdAt = new Date().toISOString();
    const newProfile: CustomerProfile = { id, name: payload.name, birthDate, createdAt };

    const details = (customer as any)?.details && typeof (customer as any).details === 'object' ? (customer as any).details : {};
    const profiles = normalizeProfiles(details?.profiles);
    const nextProfiles = [...profiles, newProfile];

    await prisma.customer.update({
      where: { id: customer.id },
      data: {
        details: {
          ...(details as any),
          profiles: nextProfiles as any,
        },
      },
      select: { id: true },
    });

    return res.status(201).json({ success: true, profile: newProfile });
  } catch (error) {
    next(error);
  }
});
}
