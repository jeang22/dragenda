import { prisma } from '../../infra/prisma';
import { CreateTotemDTO } from './devices.service.types';
import { enforceMidiasTotemLimitOnCreate, generateActivationCode, httpError, tryInsertTotemLifecycleEvent } from './devices.service.updateTotem';
import { generateAutoSlug } from './devices.service.shared';
export type { CreateTotemDTO, TotemListScope, UpdateTotemDTO } from './devices.service.types';
export { getTotemLifecycleReport, listTotems, getTotemStats } from './devices.service.shared';
export { getTotem, resetTotemActivationCode, unbindTotemDevice, updateTotem, deleteTotem, updateTotemStatus } from './devices.service.updateTotem';
export { updateTotemConfig } from './devices.service.updateTotem2';

/**
 * Cria um novo totem
 */
export async function createTotem(data: CreateTotemDTO) {
  await enforceMidiasTotemLimitOnCreate(data.companyId);

  // Gerar slug automático se não fornecido
  const slug = data.slug || await generateAutoSlug(data.companyId);

  // Verificar se slug já existe
  const existingSlug = await prisma.totem.findFirst({
    where: { companyId: data.companyId, slug },
    select: { id: true },
  });

  if (existingSlug) {
    throw httpError(409, 'Slug já está em uso. Por favor, escolha outro identificador.');
  }

  // Verificar se deviceId já existe
  if (data.deviceId) {
    const existing = await prisma.totem.findUnique({
      where: { deviceId: data.deviceId },
    });

    if (existing) {
      throw httpError(409, 'Device ID já está em uso');
    }
  }

  const totem = await prisma.totem.create({
    data: {
      name: data.name,
      slug,
      location: data.location,
      deviceId: data.deviceId,
      activationCode: data.activationCode || generateActivationCode(),
      status: data.status || 'offline',
      companyId: data.companyId,
      ownerUserId: data.actor?.userId || null,
      orientation: data.orientation === 'portrait' ? 'portrait' : 'landscape',
      lastUpdate: new Date(),
    },
    include: {
      config: true,
      pages: true,
    },
  });

  // O totem de agenda não usa páginas (dízimo, oferta etc.): os módulos ficam em TotemConfig.
  await tryInsertTotemLifecycleEvent({
    companyId: data.companyId,
    totemId: String(totem.id),
    kind: 'created',
    at: new Date(),
    actor: data.actor,
    payload: {
      name: totem.name,
      slug: totem.slug,
      location: totem.location,
      deviceId: totem.deviceId,
      createdAt: (totem as any).createdAt ? new Date((totem as any).createdAt).toISOString() : null,
    },
  });

  return totem;
}
