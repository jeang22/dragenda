/**
 * Dados de demonstração para uma empresa existente (só dev/design).
 * Uso: SEED_DEMO_COMPANY=empresa-teste npm run db:seed:demo
 * Idempotente: apaga e recria só os dados demo (legacyId com prefixo "demo-").
 */
import { prisma } from '../src/infra/prisma';

const companyId = process.env.SEED_DEMO_COMPANY || 'empresa-teste';

type DemoService = { id: string; name: string; min: number; price: number };
type DemoPro = { id: string; name: string; specialty: string };
type DemoProduct = { id: string; name: string; qty: number; low: number; cost: number; sale: number | null };
type Dataset = { services: DemoService[]; pros: DemoPro[]; products: DemoProduct[] };

// Dados de demonstração por perfil da empresa (Company.segment).
const DATASETS: Record<string, Dataset> = {
  agenda: {
    services: [
      { id: 'demo-consulta', name: 'Consulta inicial', min: 60, price: 220 },
      { id: 'demo-retorno', name: 'Retorno', min: 30, price: 120 },
      { id: 'demo-avaliacao', name: 'Avaliação completa', min: 90, price: 350 },
      { id: 'demo-sessao', name: 'Sessão terapêutica', min: 50, price: 180 },
      { id: 'demo-exame', name: 'Exame de rotina', min: 20, price: 90 },
    ],
    pros: [
      { id: 'demo-ana', name: 'Dra. Ana Ribeiro', specialty: 'Clínica geral' },
      { id: 'demo-carlos', name: 'Dr. Carlos Mendes', specialty: 'Fisioterapia' },
      { id: 'demo-marina', name: 'Marina Costa', specialty: 'Psicologia' },
    ],
    products: [
      { id: 'demo-luvas', name: 'Luvas descartáveis (cx)', qty: 42, low: 10, cost: 28, sale: null },
      { id: 'demo-gel', name: 'Gel condutor', qty: 6, low: 8, cost: 15, sale: null },
      { id: 'demo-faixa', name: 'Faixa elástica', qty: 25, low: 5, cost: 12, sale: 35 },
      { id: 'demo-creme', name: 'Creme hidratante', qty: 3, low: 5, cost: 22, sale: 59.9 },
    ],
  },
  barbearia: {
    services: [
      { id: 'demo-corte', name: 'Corte masculino', min: 40, price: 55 },
      { id: 'demo-barba', name: 'Barba com toalha quente', min: 30, price: 40 },
      { id: 'demo-combo', name: 'Corte + barba', min: 60, price: 85 },
      { id: 'demo-pezinho', name: 'Acabamento (pezinho)', min: 15, price: 20 },
      { id: 'demo-sobrancelha', name: 'Sobrancelha', min: 15, price: 25 },
    ],
    pros: [
      { id: 'demo-rafa', name: 'Rafael Navalha', specialty: 'Degradê e navalhado' },
      { id: 'demo-diego', name: 'Diego Tesoura', specialty: 'Corte clássico' },
      { id: 'demo-leo', name: 'Leonardo Barba', specialty: 'Barboterapia' },
    ],
    products: [
      { id: 'demo-pomada', name: 'Pomada modeladora', qty: 18, low: 6, cost: 22, sale: 49.9 },
      { id: 'demo-oleo', name: 'Óleo para barba', qty: 4, low: 6, cost: 18, sale: 39.9 },
      { id: 'demo-lamina', name: 'Lâminas descartáveis (cx)', qty: 30, low: 10, cost: 14, sale: null },
      { id: 'demo-shampoo', name: 'Shampoo anticaspa', qty: 9, low: 5, cost: 16, sale: 34.9 },
    ],
  },
  tatuagem: {
    services: [
      { id: 'demo-flash', name: 'Flash (até 7 cm)', min: 60, price: 250 },
      { id: 'demo-fineline', name: 'Fineline pequena', min: 90, price: 350 },
      { id: 'demo-sessao-tattoo', name: 'Sessão de fechamento', min: 240, price: 1200 },
      { id: 'demo-retoque', name: 'Retoque', min: 45, price: 100 },
      { id: 'demo-piercing', name: 'Piercing', min: 30, price: 90 },
    ],
    pros: [
      { id: 'demo-nina', name: 'Nina Traço', specialty: 'Fineline' },
      { id: 'demo-vitor', name: 'Vitor Sombra', specialty: 'Realismo' },
      { id: 'demo-kai', name: 'Kai Old School', specialty: 'Tradicional' },
    ],
    products: [
      { id: 'demo-pomada-tattoo', name: 'Pomada cicatrizante', qty: 20, low: 6, cost: 18, sale: 39.9 },
      { id: 'demo-agulhas', name: 'Agulhas (cx)', qty: 4, low: 6, cost: 80, sale: null },
      { id: 'demo-tinta', name: 'Tinta preta', qty: 12, low: 4, cost: 90, sale: null },
      { id: 'demo-filme', name: 'Filme protetor', qty: 15, low: 5, cost: 25, sale: 45 },
    ],
  },
  studio: {
    services: [
      { id: 'demo-escova', name: 'Escova modelada', min: 45, price: 70 },
      { id: 'demo-hidratacao', name: 'Hidratação profunda', min: 60, price: 110 },
      { id: 'demo-manicure', name: 'Manicure', min: 45, price: 45 },
      { id: 'demo-design', name: 'Design de sobrancelha', min: 30, price: 50 },
      { id: 'demo-coloracao', name: 'Coloração', min: 120, price: 260 },
    ],
    pros: [
      { id: 'demo-bia', name: 'Beatriz Lima', specialty: 'Cabelo e coloração' },
      { id: 'demo-clara', name: 'Clara Nogueira', specialty: 'Unhas' },
      { id: 'demo-sofia', name: 'Sofia Andrade', specialty: 'Sobrancelhas e estética' },
    ],
    products: [
      { id: 'demo-mascara', name: 'Máscara capilar', qty: 14, low: 5, cost: 38, sale: 89.9 },
      { id: 'demo-esmalte', name: 'Esmaltes (kit)', qty: 3, low: 5, cost: 60, sale: null },
      { id: 'demo-tintura', name: 'Tintura profissional', qty: 22, low: 8, cost: 29, sale: null },
      { id: 'demo-serum', name: 'Sérum finalizador', qty: 7, low: 4, cost: 31, sale: 74.9 },
    ],
  },
};

const CUSTOMERS = [
  'Beatriz Almeida', 'Rafael Souza', 'Juliana Martins', 'Thiago Barbosa', 'Camila Duarte', 'Lucas Ferreira',
  'Fernanda Lima', 'Gustavo Rocha', 'Patrícia Nunes', 'Bruno Carvalho', 'Aline Teixeira', 'Diego Moreira',
  'Larissa Pinto', 'Rodrigo Azevedo', 'Mariana Castro', 'Felipe Araújo', 'Carolina Dias', 'André Cardoso',
];
const phone = (i: number) => `55119${String(80000000 + i * 137).padStart(8, '0')}`;
const pick = <T,>(a: T[], i: number) => a[i % a.length];

async function main() {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, segment: true } });
  if (!company) throw new Error(`Empresa não encontrada: ${companyId}`);
  const { services: SERVICES, pros: PROS, products: PRODUCTS } = DATASETS[String(company.segment)] || DATASETS.agenda;

  const demoBookings = await prisma.agendaTotemBooking.findMany({
    where: { companyId, metadata: { path: ['demo'], equals: true } },
    select: { id: true },
  });
  const ids = demoBookings.map((b) => b.id);
  await prisma.agendaAttendance.deleteMany({ where: { companyId, bookingId: { in: ids } } });
  await prisma.agendaTotemBooking.deleteMany({ where: { id: { in: ids } } });
  // Movimentações, reservas e ajustes referenciam o produto (onDelete: Restrict): saem antes dele.
  const demoProductIds = (await prisma.stockProduct.findMany({ where: { companyId, legacyId: { startsWith: 'demo-' } }, select: { id: true } })).map((p) => p.id);
  await prisma.stockMovement.deleteMany({ where: { productId: { in: demoProductIds } } });
  await prisma.stockReservation.deleteMany({ where: { productId: { in: demoProductIds } } });
  await prisma.stockAdjustment.deleteMany({ where: { productId: { in: demoProductIds } } });
  await prisma.stockProduct.deleteMany({ where: { companyId, legacyId: { startsWith: 'demo-' } } });
  await prisma.barberService.deleteMany({ where: { companyId, legacyId: { startsWith: 'demo-' } } });
  await prisma.barberProfessional.deleteMany({ where: { companyId, legacyId: { startsWith: 'demo-' } } });
  await prisma.customer.deleteMany({ where: { companyId, details: { path: ['demo'], equals: true } } });

  await prisma.barberService.createMany({
    data: SERVICES.map((s) => ({ companyId, legacyId: s.id, name: s.name, durationMinutes: s.min, price: s.price })),
  });
  for (const p of PROS) {
    const created = await prisma.barberProfessional.create({
      data: { companyId, legacyId: p.id, name: p.name, specialty: p.specialty },
    });
    await prisma.professionalSchedule.createMany({
      data: [1, 2, 3, 4, 5].flatMap((weekday) => [
        { companyId, professionalId: created.id, weekday, startsAt: new Date('1970-01-01T08:00:00Z'), endsAt: new Date('1970-01-01T12:00:00Z') },
        { companyId, professionalId: created.id, weekday, startsAt: new Date('1970-01-01T14:00:00Z'), endsAt: new Date('1970-01-01T18:00:00Z') },
      ]),
    });
  }
  await prisma.customer.createMany({
    data: CUSTOMERS.map((name, i) => ({
      companyId,
      name,
      phone: phone(i),
      phoneNorm: phone(i),
      email: `${name.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/ /g, '.')}@exemplo.com`,
      details: { demo: true },
    })),
  });
  for (const p of PRODUCTS) {
    await prisma.stockProduct.create({
      data: {
        companyId, legacyId: p.id, name: p.name, category: 'Insumos',
        stockQuantity: p.qty, lowStockThreshold: p.low, averageCost: p.cost,
        salePrice: p.sale, soldToCustomer: p.sale != null,
      },
    });
  }

  // Agendamentos: 21 dias passados (concluídos/cancelados) + 14 dias à frente.
  const now = new Date();
  let n = 0;
  for (let day = -21; day <= 14; day++) {
    const base = new Date(now);
    base.setDate(base.getDate() + day);
    const wd = base.getDay();
    if (wd === 0 || wd === 6) continue;
    const perDay = 3 + (n % 3);
    for (let k = 0; k < perDay; k++, n++) {
      const startsAt = new Date(base);
      startsAt.setHours(8 + k * 2 + (k > 1 ? 1 : 0), k % 2 ? 30 : 0, 0, 0);
      const svc = pick(SERVICES, n);
      const pro = pick(PROS, n + k);
      const cust = pick(CUSTOMERS, n * 3 + k);
      const past = startsAt < now;
      const status = past ? (n % 9 === 0 ? 'CANCELLED' : 'COMPLETED') : n % 4 === 0 ? 'PENDING' : 'CONFIRMED';
      const booking = await prisma.agendaTotemBooking.create({
        data: {
          companyId, phone: phone(CUSTOMERS.indexOf(cust)), serviceKey: svc.id, professionalKey: pro.id,
          startsAt, status, customerName: cust, metadata: { demo: true },
        },
      });
      if (status === 'COMPLETED') {
        const end = new Date(startsAt.getTime() + svc.min * 60000);
        await prisma.agendaAttendance.create({
          data: {
            companyId, bookingId: booking.id, status: 'closed', phone: booking.phone, customerName: cust,
            scheduledAt: startsAt, startedAt: startsAt, endedAt: end, professionalKey: pro.id, total: svc.price,
            metadata: { demo: true },
            services: { create: [{ companyId, serviceKey: svc.id, name: svc.name, unitPrice: svc.price, quantity: 1, lineType: 'base' }] },
          },
        });
      }
    }
  }
  console.log(`[demo] ${companyId}: ${SERVICES.length} serviços, ${PROS.length} profissionais, ${CUSTOMERS.length} clientes, ${PRODUCTS.length} produtos, ${n} agendamentos`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
