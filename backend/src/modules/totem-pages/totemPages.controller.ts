import { Request, Response } from 'express';
import { totemPageService } from './totemPages.service';
import { appLogger } from '../../infra/logger';

/**
 * TotemPagesController - Controlador de Páginas do Totem
 * 
 * Endpoints REST para gerenciar páginas
 */
export class TotemPagesController {
  /**
   * GET /api/public/totems/:companyId/:slug/pages
   * Retorna páginas ativas para execução pública do totem
   * Slug agora é único por igreja (companyId)
   */
  async listActivePagesBySlug(req: Request, res: Response) {
    try {
      appLogger.log('[totemPages] PUBLIC ROUTE CALLED - no auth required');
      const { companyId, slug } = req.params;
      const result = await totemPageService.getActivePagesBySlug(companyId, slug);
      appLogger.log('[totemPages] Public fetch for company', companyId, 'slug', slug);
      res.json(result); // Retorna { pages, config }
    } catch (error: any) {
      const statusCode = error?.statusCode ?? (error?.message?.includes('não encontrado') ? 404 : 500);
      res.status(statusCode).json({
        error: error?.message || 'Erro ao carregar páginas do totem',
      });
    }
  }

  /**
   * GET /api/public/totems/:companyId/pages
   * Retorna páginas ativas + config do totem padrão da empresa
   * (para links públicos como /senha/:companyId)
   */
  async listActivePagesByCompany(req: Request, res: Response) {
    try {
      const { companyId } = req.params;
      const result = await totemPageService.getActivePagesByCompany(companyId);
      res.json(result); // { pages, config, segment }
    } catch (error: any) {
      const statusCode = error?.statusCode ?? (error?.message?.includes('não encontrado') ? 404 : 500);
      res.status(statusCode).json({
        error: error?.message || 'Erro ao carregar páginas do totem',
      });
    }
  }

  /**
   * GET /api/totems/:totemId/pages
   * Lista todas as páginas de um totem
   */
  async listPages(req: Request, res: Response) {
    try {
      const { totemId } = req.params;
      const activeOnly = req.query.activeOnly === 'true';

      const pages = await totemPageService.getPagesByTotem(totemId, activeOnly);

      res.json({
        success: true,
        data: pages,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * GET /api/totem-pages/:pageId
   * Busca uma página específica
   */
  async getPage(req: Request, res: Response) {
    try {
      const { pageId } = req.params;

      const page = await totemPageService.getPageById(pageId);

      if (!page) {
        return res.status(404).json({
          success: false,
          message: 'Página não encontrada',
        });
      }

      res.json({
        success: true,
        data: page,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * POST /api/totems/:totemId/pages
   * Cria uma nova página
   */
  async createPage(req: Request, res: Response) {
    try {
      const { totemId } = req.params;
      const { type, name, icon, order, active, config } = req.body;

      // Validação básica
      if (!type || !name || !config) {
        return res.status(400).json({
          success: false,
          message: 'Campos obrigatórios: type, name, config',
        });
      }

      const normalizedIcon =
        icon === undefined
          ? '📄'
          : (() => {
              const v = String(icon ?? '').trim();
              return v ? v : null;
            })();

      const page = await totemPageService.createPage({
        totemId,
        type,
        name,
        icon: normalizedIcon,
        order: order || 0,
        active: active ?? false,
        config,
      });

      res.status(201).json({
        success: true,
        data: page,
        message: 'Página criada com sucesso',
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * PUT /api/totem-pages/:pageId
   * Atualiza uma página
   */
  async updatePage(req: Request, res: Response) {
    try {
      const { pageId } = req.params;
      const { name, icon, order, active, config } = req.body;

      const page = await totemPageService.updatePage(pageId, {
        name,
        icon,
        order,
        active,
        config,
      });

      res.json({
        success: true,
        data: page,
        message: 'Página atualizada com sucesso',
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * PATCH /api/totem-pages/:pageId/toggle
   * Ativa/desativa uma página
   */
  async toggleActive(req: Request, res: Response) {
    try {
      const { pageId } = req.params;

      const page = await totemPageService.toggleActive(pageId);

      res.json({
        success: true,
        data: page,
        message: `Página ${page.active ? 'ativada' : 'desativada'} com sucesso`,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * PUT /api/totems/:totemId/pages/reorder
   * Reordena páginas
   */
  async reorderPages(req: Request, res: Response) {
    try {
      const { totemId } = req.params;
      const { pageOrders } = req.body; // Array de { id, order }

      if (!Array.isArray(pageOrders)) {
        return res.status(400).json({
          success: false,
          message: 'pageOrders deve ser um array',
        });
      }

      const pages = await totemPageService.reorderPages(totemId, pageOrders);

      res.json({
        success: true,
        data: pages,
        message: 'Páginas reordenadas com sucesso',
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * DELETE /api/totem-pages/:pageId
   * Exclui uma página
   */
  async deletePage(req: Request, res: Response) {
    try {
      const { pageId } = req.params;

      await totemPageService.deletePage(pageId);

      res.json({
        success: true,
        message: 'Página excluída com sucesso',
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * POST /api/totem-pages/:pageId/duplicate
   * Duplica uma página
   */
  async duplicatePage(req: Request, res: Response) {
    try {
      const { pageId } = req.params;

      const page = await totemPageService.duplicatePage(pageId);

      res.status(201).json({
        success: true,
        data: page,
        message: 'Página duplicada com sucesso',
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * GET /api/totems/:totemId/pages/stats
   * Estatísticas das páginas
   */
  async getStats(req: Request, res: Response) {
    try {
      const { totemId } = req.params;

      const stats = await totemPageService.getPageStats(totemId);

      res.json({
        success: true,
        data: stats,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
}

export const totemPagesController = new TotemPagesController();
