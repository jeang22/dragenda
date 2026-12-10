/**
 * Seed idempotente do Studio Time (banco novo e vazio).
 *
 *
 * Variáveis opcionais:
 *   SEED_TRIAL_DAYS            dias do plano de teste (padrão 7)
 *   SEED_MONTHLY_PRICE         preço do plano mensal (padrão 0 — defina antes de cobrar)
 *   SEED_SUPERADMIN_EMAIL      cria/atualiza um SuperAdmin com este e-mail
 *   SEED_SUPERADMIN_PASSWORD   senha do SuperAdmin (mín. 8 caracteres)
 */
import bcrypt from 'bcrypt';
import { prisma } from '../src/infra/prisma';

// Planos do seed valem para qualquer tipo de negócio.
const SEGMENT = 'todos';

async function ensurePlan(name: string, data: { monthlyPrice: number; modules?: Record<string, unknown> }) {
  const existing = await prisma.plan.findFirst({ where: { segment: SEGMENT, name } });
  if (existing) {
    console.log(`[seed] plano já existe: ${name}`);
    return existing;
  }
  const created = await prisma.plan.create({
    data: {
      name,
      segment: SEGMENT,
      monthlyPrice: data.monthlyPrice,
      validity: 'MONTHLY',
      modules: (data.modules ?? {}) as any,
      visible: true,
      active: true,
    },
  });
  console.log(`[seed] plano criado: ${name} (${created.id})`);
  return created;
}

async function main() {
  const trialDays = Math.max(1, Number(process.env.SEED_TRIAL_DAYS || 7) || 7);
  const monthlyPrice = Math.max(0, Number(process.env.SEED_MONTHLY_PRICE || 0) || 0);

  await ensurePlan('Teste grátis', { monthlyPrice: 0, modules: { trial: { days: trialDays } } });
  await ensurePlan('Plano mensal', { monthlyPrice });


  const email = String(process.env.SEED_SUPERADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.SEED_SUPERADMIN_PASSWORD || '');
  if (email) {
    if (password.length < 8) throw new Error('SEED_SUPERADMIN_PASSWORD deve ter ao menos 8 caracteres.');
    const hash = await bcrypt.hash(password, 10);
    const username = email.split('@')[0];
    await prisma.superAdmin.upsert({
      where: { email },
      create: { email, username, password: hash, scope: 'full', active: true },
      update: { password: hash, active: true },
    });
    console.log(`[seed] superadmin pronto: ${email}`);
  }
}

main()
  .catch((err) => {
    console.error('[seed] falhou:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(process.exitCode ?? 0);
  });
