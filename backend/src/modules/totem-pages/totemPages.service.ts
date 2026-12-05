import { prisma } from '../../infra/prisma';
import { invalidateTotemBootstrapCache } from '../totems/bootstrapCache';
import { getCompanyR2Account } from '../../services/r2Router.service';
import { deleteR2PointersBestEffort, extractR2PointersFromJson } from '../../utils/r2MediaCleanup';
import { appLogger } from '../../infra/logger';
import { PageConfig, PageType } from './totemPages.service.types';
import { createHttpError } from './totemPages.service.shared';
export type { PageType, PageConfig } from './totemPages.service.types';

/**
 * TotemPageService - Serviço de Gerenciamento de Páginas
 * 
 * Responsável por toda a lógica de negócio relacionada às páginas do totem
 */
export class TotemPageService {
  /**
   * Lista todas as páginas de um totem
   */
  async getPagesByTotem(totemId: string, activeOnly: boolean = false) {
    const where = activeOnly
      ? { totemId, active: true }
      : { totemId };

    const pages = await prisma.totemPage.findMany({
      where,
      orderBy: { order: 'asc' },
    });

    return pages;
  }

  /**
   * Lista páginas ativas usando companyId + slug do totem
   * Usado pelo frontend dos totens para validar se o dispositivo existe
   * Escopo garantido: slug único dentro de cada igreja
   */
  async getActivePagesBySlug(companyId: string | undefined, slugOrId: string | undefined) {
    const normalizedCompanyId = companyId?.trim();
    const normalizedSlug = slugOrId?.trim();

    if (!normalizedCompanyId || !normalizedSlug) {
      throw createHttpError('CompanyId e slug do totem são obrigatórios.', 400);
    }

    const totem = await prisma.totem.findFirst({
      where: {
        companyId: normalizedCompanyId,
        OR: [
          { slug: { equals: normalizedSlug, mode: 'insensitive' } },
          { id: normalizedSlug },
        ],
      },
      select: { 
        id: true, 
        status: true,
        config: true, // Incluir configuração do totem
      },
    });

    if (!totem) {
      throw createHttpError('Totem não encontrado ou removido.', 404);
    }

    if (totem.status !== 'online') {
      throw createHttpError('Totem está offline no momento.', 423);
    }

    const pages = await prisma.totemPage.findMany({
      where: { totemId: totem.id, active: true },
      orderBy: { order: 'asc' },
    });

    return { 
      pages,
      config: totem.config, // Retornar config também
    };
  }

  /**
   * Lista páginas ativas usando apenas companyId (sem depender de um totem específico/online).
   * Usado por links públicos do tipo /senha/:companyId.
   */
  async getActivePagesByCompany(companyId: string | undefined) {
    const normalizedCompanyId = companyId?.trim();
    if (!normalizedCompanyId) {
      throw createHttpError('CompanyId é obrigatório.', 400);
    }

    const resolveQueueKeyFromSegment = (segment: unknown): 'clinicQueue' | 'universalQueue' => {
      const s = String(segment || '').trim().toLowerCase();
      if (s.includes('clin')) return 'clinicQueue';
      return 'universalQueue';
    };

    const readQueueSessionStatus = (metadata: any, key: 'clinicQueue' | 'universalQueue'): 'OPEN' | 'CLOSED' => {
      const sessions = (metadata?.queueSessions as any) || {};
      const raw = sessions?.[key] || null;
      const status = String(raw?.status || '').trim().toUpperCase();
      return status === 'OPEN' ? 'OPEN' : 'CLOSED';
    };

    const totem = await prisma.totem.findFirst({
      where: { companyId: normalizedCompanyId },
      orderBy: [{ updatedAt: 'desc' }],
      select: {
        id: true,
        slug: true,
        config: true,
        company: { select: { segment: true, metadata: true } },
      },
    });

    if (!totem) {
      throw createHttpError('Totem não encontrado para esta empresa.', 404);
    }

    const pages = await prisma.totemPage.findMany({
      where: { totemId: totem.id, active: true },
      orderBy: { order: 'asc' },
    });

    const segment = (totem as any)?.company?.segment || null;
    const metadata = (totem as any)?.company?.metadata || null;
    const queueKey = resolveQueueKeyFromSegment(segment);
    const queueSessionStatus = readQueueSessionStatus(metadata, queueKey);

    return {
      pages,
      config: totem.config,
      slug: (totem as any)?.slug ?? null,
      segment,
      queueSession: {
        status: queueSessionStatus,
        message:
          queueSessionStatus === 'OPEN'
            ? null
            : 'Não estamos no horário de emissão de senhas. Aguarde a abertura da sessão.',
      },
    };
  }

  /**
   * Busca uma página específica
   */
  async getPageById(pageId: string) {
    const page = await prisma.totemPage.findUnique({
      where: { id: pageId },
      include: {
        totem: {
          include: {
            company: true,
          },
        },
      },
    });

    return page;
  }

  /**
   * Cria uma nova página
   * 
   * REGRA: O tipo não pode ser alterado após a criação
   */
  async createPage(data: {
    totemId: string;
    type: PageType;
    name: string;
    icon?: string | null;
    order: number;
    active: boolean;
    config: PageConfig;
  }) {
    // Valida se o totem existe
    const totem = await prisma.totem.findUnique({
      where: { id: data.totemId },
    });

    if (!totem) {
      throw new Error('Totem não encontrado');
    }

    // Cria a página
    const page = await prisma.totemPage.create({
      data: {
        totemId: data.totemId,
        type: data.type,
        name: data.name,
        icon: data.icon ?? null,
        order: data.order,
        active: data.active,
        config: data.config as any, // Prisma Json type
      },
    });

    await invalidateTotemBootstrapCache(data.totemId, totem.companyId, 'REDIS_TOTEM_BOOTSTRAP_INVALIDATED_BY_TOTEM_CONFIG');

    return page;
  }

  /**
   * Atualiza uma página existente
   * 
   * IMPORTANTE: O tipo não pode ser alterado
   */
  async updatePage(
    pageId: string,
    data: {
      name?: string;
      icon?: string;
      order?: number;
      active?: boolean;
      config?: PageConfig;
    }
  ) {
    // Verifica se a página existe
    const existingPage = await prisma.totemPage.findUnique({
      where: { id: pageId },
      include: {
        totem: { select: { id: true, companyId: true } },
      },
    });

    if (!existingPage) {
      throw new Error('Página não encontrada');
    }

    const cleanupOldAssets = async () => {
      if (data.config === undefined) return;

      const companyId = String((existingPage as any)?.totem?.companyId || '').trim().toLowerCase();
      if (!companyId) return;

      try {
        const r2Config = await getCompanyR2Account(companyId);
        const beforePtrs = extractR2PointersFromJson((existingPage as any).config, { r2Config });
        const afterPtrs = extractR2PointersFromJson(data.config, { r2Config });

        const afterSet = new Set(afterPtrs.map((p) => `${p.companyId}|${p.key}`));
        const removed = beforePtrs.filter((p) => !afterSet.has(`${p.companyId}|${p.key}`));
        if (removed.length) {
          await deleteR2PointersBestEffort(removed);
        }
      } catch (e: any) {
        appLogger.warn('[R2 CLEANUP] Falha no cleanup de assets (updatePage):', e?.message || e);
      }
    };

    // Atualiza a página (excluindo o tipo)
    const page = await prisma.totemPage.update({
      where: { id: pageId },
      data: {
        name: data.name,
        icon: data.icon,
        order: data.order,
        active: data.active,
        config: data.config as any,
      },
    });

    await cleanupOldAssets();

    await invalidateTotemBootstrapCache(
      (existingPage as any).totemId,
      (existingPage as any)?.totem?.companyId,
      'REDIS_TOTEM_BOOTSTRAP_INVALIDATED_BY_TOTEM_CONFIG',
    );

    return page;
  }

  /**
   * Altera apenas o status ativo/inativo
   */
  async toggleActive(pageId: string) {
    const page = await prisma.totemPage.findUnique({
      where: { id: pageId },
    });

    if (!page) {
      throw new Error('Página não encontrada');
    }

    const updated = await prisma.totemPage.update({
      where: { id: pageId },
      data: { active: !page.active },
    });

    await invalidateTotemBootstrapCache(page.totemId, undefined, 'REDIS_TOTEM_BOOTSTRAP_INVALIDATED_BY_TOTEM_CONFIG');

    return updated;
  }

  /**
   * Reordena páginas
   */
  async reorderPages(totemId: string, pageOrders: { id: string; order: number }[]) {
    // Atualiza a ordem de cada página em uma transação
    await prisma.$transaction(
      pageOrders.map((item) =>
        prisma.totemPage.update({
          where: { id: item.id },
          data: { order: item.order },
        })
      )
    );

    await invalidateTotemBootstrapCache(totemId, undefined, 'REDIS_TOTEM_BOOTSTRAP_INVALIDATED_BY_TOTEM_CONFIG');

    return this.getPagesByTotem(totemId);
  }

  /**
   * Exclui uma página
   */
  async deletePage(pageId: string) {
    const page = await prisma.totemPage.findUnique({
      where: { id: pageId },
      include: {
        totem: { select: { id: true, companyId: true } },
      },
    });

    if (!page) {
      throw new Error('Página não encontrada');
    }

    const companyId = String((page as any)?.totem?.companyId || '').trim().toLowerCase();
    let pointersToDelete: Array<{ companyId: string; key: string }> = [];
    if (companyId) {
      try {
        const r2Config = await getCompanyR2Account(companyId);
        pointersToDelete = extractR2PointersFromJson((page as any).config, { r2Config });
      } catch (e: any) {
        appLogger.warn('[R2 CLEANUP] Falha ao preparar cleanup de assets (deletePage):', e?.message || e);
      }
    }

    await prisma.totemPage.delete({
      where: { id: pageId },
    });

    if (pointersToDelete.length) {
      await deleteR2PointersBestEffort(pointersToDelete);
    }

    await invalidateTotemBootstrapCache(page.totemId, companyId || undefined, 'REDIS_TOTEM_BOOTSTRAP_INVALIDATED_BY_TOTEM_CONFIG');

    return { success: true, message: 'Página excluída com sucesso' };
  }

  /**
   * Duplica uma página existente
   */
  async duplicatePage(pageId: string) {
    const originalPage = await prisma.totemPage.findUnique({
      where: { id: pageId },
    });

    if (!originalPage) {
      throw new Error('Página não encontrada');
    }

    // Cria uma cópia com nome modificado e inativa por padrão
    const duplicated = await prisma.totemPage.create({
      data: {
        totemId: originalPage.totemId,
        type: originalPage.type,
        name: `${originalPage.name} (Cópia)`,
        icon: originalPage.icon,
        order: originalPage.order + 1,
        active: false, // Inativa por padrão
        config: originalPage.config as any,
      },
    });

    await invalidateTotemBootstrapCache(originalPage.totemId, undefined, 'REDIS_TOTEM_BOOTSTRAP_INVALIDATED_BY_TOTEM_CONFIG');

    return duplicated;
  }

  /**
   * Retorna estatísticas das páginas
   */
  async getPageStats(totemId: string) {
    const total = await prisma.totemPage.count({
      where: { totemId },
    });

    const active = await prisma.totemPage.count({
      where: { totemId, active: true },
    });

    const byType = await prisma.totemPage.groupBy({
      by: ['type'],
      where: { totemId },
      _count: true,
    });

    return {
      total,
      active,
      inactive: total - active,
      byType: byType.reduce((acc: Record<string, number>, item: any) => {
        acc[item.type] = item._count;
        return acc;
      }, {} as Record<string, number>),
    };
  }
}

export const totemPageService = new TotemPageService();
