import bcrypt from 'bcrypt';
import { prisma } from '../../infra/prisma';

export type CompanyUserPublic = {
  id: string;
  email: string;
  name: string | null;
  role: string;
  photoUrl: string | null;
  createdAt: string;
};

function cleanOptionalText(value: unknown) {
  if (value === undefined) return undefined;
  const text = String(value ?? '').trim();
  return text || null;
}

function normalizeModuleFromSegment(segment: unknown) {
  const value = String(segment || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (['agenda', 'time', 'agendamento', 'barber', 'barbearia', 'studio', 'tatuagem'].includes(value)) return 'agenda';
  return value || 'unknown';
}

function toPublicUser(user: any): CompanyUserPublic {
  return {
    id: String(user.id),
    email: String(user.email || ''),
    name: user.name || null,
    role: String(user.role || ''),
    photoUrl: user.photoUrl || null,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function listCompanyUsers(companyId: string): Promise<CompanyUserPublic[]> {
  const users = await (prisma as any).user.findMany({
    where: { companyId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      photoUrl: true,
      createdAt: true,
    },
  });

  return users.map(toPublicUser);
}

export async function createCompanyUser(
  companyId: string,
  input: { email: string; password: string; role: string; name?: string | null; photoUrl?: string | null }
) {
  const email = (input.email || '').trim().toLowerCase();
  const password = String(input.password || '');
  const role = (input.role || '').trim();
  const name = cleanOptionalText(input.name);

  if (!email) throw new Error('Email e obrigatorio');
  if (!password) throw new Error('Senha e obrigatoria');
  if (!role) throw new Error('Role e obrigatoria');

  const hashedPassword = await bcrypt.hash(password, 10);
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { segment: true },
  });
  const module = normalizeModuleFromSegment(company?.segment);

  const user = await (prisma as any).user.create({
    data: {
      email,
      ...(name !== undefined ? { name } : {}),
      photoUrl: cleanOptionalText(input.photoUrl),
      passwordHash: hashedPassword,
      role,
      companyId,
      module,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      photoUrl: true,
      createdAt: true,
    },
  });

  return toPublicUser(user);
}

export async function updateCompanyUser(
  companyId: string,
  userId: string,
  input: { role?: string; password?: string; name?: string | null; photoUrl?: string | null }
) {
  const data: { role?: string; password?: string; name?: string | null; photoUrl?: string | null } = {};

  if (typeof input.role === 'string' && input.role.trim()) {
    data.role = input.role.trim();
  }

  const name = cleanOptionalText(input.name);
  if (name !== undefined) {
    data.name = name;
  }
  const photoUrl = cleanOptionalText(input.photoUrl);
  if (photoUrl !== undefined) {
    data.photoUrl = photoUrl;
  }

  if (typeof input.password === 'string' && input.password.trim()) {
    data.password = await bcrypt.hash(input.password, 10);
  }

  if (!Object.keys(data).length) {
    throw new Error('Nada para atualizar');
  }

  const result = await (prisma as any).user.updateMany({
    where: { id: userId, companyId },
    data: {
      ...(data.role ? { role: data.role } : {}),
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.photoUrl !== undefined ? { photoUrl: data.photoUrl } : {}),
      ...(data.password ? { passwordHash: data.password } : {}),
    },
  });

  if (result.count === 0) return null;

  const user = await (prisma as any).user.findFirst({
    where: { id: userId, companyId },
    select: { id: true, email: true, name: true, role: true, photoUrl: true, createdAt: true },
  });

  if (!user) return null;

  return toPublicUser(user);
}

export async function deleteCompanyUser(companyId: string, userId: string) {
  const result = await prisma.user.deleteMany({
    where: { id: userId, companyId },
  });
  return result.count;
}
