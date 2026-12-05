/**
 * ============================================
 * IGREJA PAYMENTS CONTROLLER
 * ============================================
 * Controlador de pagamentos para igrejas
 */

import { Response } from 'express';
import { AuthenticatedRequest } from '../../middlewares/auth';
import { appLogger } from '../../infra/logger';
import { loadOAuthConfig } from './mercadopago-accounts.controller.loadOAuthConfig';
import { signOAuthState, verifyOAuthState } from './mercadopago-accounts.controller.verifyOAuthState';
import { paymentService, resolveBaseUrl } from './mercadopago-accounts.controller.shared';

export class MercadoPagoAccountsController {
  
  /**
   * GET /api/mercadopago-accounts/accounts
   * Lista contas Mercado Pago conectadas
   */
  async listAccounts(req: AuthenticatedRequest, res: Response) {
    try {
      const companyId = req.user?.companyId;
      
      if (!companyId) {
        return res.status(401).json({ error: 'Usuário não autenticado' });
      }

      const accounts = await paymentService.listMercadoPagoAccounts(companyId);
      
      return res.json({
        accounts: accounts.map(acc => ({
          id: acc.id,
          collectorId: acc.collectorId,
          active: acc.active,
          createdAt: acc.createdAt
        }))
      });
    } catch (error) {
      appLogger.error('[CONTROLLER] Erro ao listar contas:', error);
      return res.status(500).json({ error: 'Erro ao buscar contas Mercado Pago' });
    }
  }

  /**
   * GET /api/mercadopago-accounts/oauth/connect
   * Inicia fluxo OAuth do Mercado Pago
   */
  async initiateOAuth(req: AuthenticatedRequest, res: Response) {
    try {
      const companyId = req.user?.companyId;
      
      if (!companyId) {
        return res.status(401).json({ error: 'Usuário não autenticado' });
      }

      // Busca Client ID da configuração global
      const { getDbPool } = require('../../database');
      const pool = getDbPool();
      
      const oauthConfig = await loadOAuthConfig(pool);

      if (!oauthConfig || !oauthConfig.client_id) {
        return res.status(500).json({ 
          error: 'Configuração OAuth não encontrada. Configure CLIENT_ID e CLIENT_SECRET primeiro.' 
        });
      }
      const clientId = oauthConfig.client_id;

      if (!clientId) {
        return res.status(500).json({ error: 'Client ID do Mercado Pago não configurado' });
      }

      const redirectUri = `${resolveBaseUrl()}/api/mp/callback`;
      const returnToRaw = (req.query?.returnTo as string | undefined) ?? undefined;
      const returnTo = typeof returnToRaw === 'string' && returnToRaw.startsWith('/') ? returnToRaw : undefined;

      const state = signOAuthState({ companyId, returnTo });

      const authUrl = `https://auth.mercadopago.com.br/authorization?client_id=${clientId}&response_type=code&platform_id=mp&state=${state}&redirect_uri=${encodeURIComponent(redirectUri)}`;

      return res.json({ authUrl });
      
    } catch (error) {
      appLogger.error('[CONTROLLER] Erro ao iniciar OAuth:', error);
      return res.status(500).json({ error: 'Erro ao iniciar conexão com Mercado Pago' });
    }
  }

  /**
   * GET /api/mercadopago-accounts/oauth/callback
   * Callback do OAuth do Mercado Pago
   */
  async handleOAuthCallback(req: AuthenticatedRequest, res: Response) {
    try {
      const { code, state } = req.query;

      if (!code || !state) {
        return res.status(400).send('Parâmetros inválidos no callback OAuth');
      }

      // Valida o state assinado para impedir adulteracao de tenant no callback OAuth.
      const stateData = verifyOAuthState(String(state));
      const companyId = stateData.companyId;
      const returnTo = typeof stateData?.returnTo === 'string' && stateData.returnTo.startsWith('/')
        ? String(stateData.returnTo)
        : '';

      // Busca credenciais OAuth da aplicação
      const { getDbPool } = require('../../database');
      const pool = getDbPool();
      
      const oauthConfig = await loadOAuthConfig(pool);
      const { client_id, client_secret } = oauthConfig;

      if (!client_id || !client_secret) {
        return res.status(500).send('Client ID/Secret não configurados');
      }

      const redirectUri = `${resolveBaseUrl()}/api/mp/callback`;

      // Troca o code pelo access_token
      const axios = require('axios');
      const tokenResponse = await axios.post('https://api.mercadopago.com/oauth/token', {
        grant_type: 'authorization_code',
        client_id,
        client_secret,
        code,
        redirect_uri: redirectUri
      });

      const tokens = tokenResponse.data;

      // Salva a conta no banco
      await paymentService.saveMercadoPagoAccount(companyId, tokens);

      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
      const successRedirect = returnTo
        ? `${frontendUrl}${returnTo}${returnTo.includes('?') ? '&' : '?'}success=true`
        : `${frontendUrl}/sistema?mp_connected=true`;

      const payload = {
        type: 'mp_oauth_result',
        success: true,
        companyId,
        returnTo: returnTo || '',
      };

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(`<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Mercado Pago</title>
  </head>
  <body>
    <script>
      (function () {
        var payload = ${JSON.stringify(payload)};
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(payload, '*');
          }
        } catch (e) {}

        try { window.close(); } catch (e) {}
        setTimeout(function () {
          // Fallback: se não estiver em popup, volta pro painel
          window.location.href = ${JSON.stringify(successRedirect)};
        }, 250);
      })();
    </script>
  </body>
</html>`);
      
    } catch (error: any) {
      appLogger.error('[CONTROLLER] Erro no callback OAuth:', error.response?.data || error);
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
      let returnTo = '';
      let companyId = '';
      try {
        const state = req.query?.state;
        if (typeof state === 'string') {
          const stateData = verifyOAuthState(state);
          companyId = String(stateData?.companyId || '');
          returnTo = typeof stateData?.returnTo === 'string' && stateData.returnTo.startsWith('/')
            ? String(stateData.returnTo)
            : '';
        }
      } catch {
        // ignore
      }

      const errorRedirect = returnTo
        ? `${frontendUrl}${returnTo}${returnTo.includes('?') ? '&' : '?'}error=oauth_failed`
        : `${frontendUrl}/sistema?mp_error=oauth_failed`;

      const payload = {
        type: 'mp_oauth_result',
        success: false,
        companyId,
        returnTo: returnTo || '',
        error: 'oauth_failed',
      };

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(`<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Mercado Pago</title>
  </head>
  <body>
    <script>
      (function () {
        var payload = ${JSON.stringify(payload)};
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(payload, '*');
          }
        } catch (e) {}

        try { window.close(); } catch (e) {}
        setTimeout(function () {
          window.location.href = ${JSON.stringify(errorRedirect)};
        }, 250);
      })();
    </script>
  </body>
</html>`);
    }
  }

  /**
   * DELETE /api/mercadopago-accounts/accounts/:accountId
   * Desconecta uma conta do Mercado Pago
   */
  async disconnectAccount(req: AuthenticatedRequest, res: Response) {
    try {
      const { accountId } = req.params;
      const companyId = req.user?.companyId;

      if (!companyId) {
        return res.status(401).json({ error: 'Usuário não autenticado' });
      }

      // Verifica se a conta pertence à empresa
      const account = await paymentService.getMercadoPagoAccount(accountId);
      
      if (!account || account.companyId !== companyId) {
        return res.status(404).json({ error: 'Conta não encontrada' });
      }

      await paymentService.disconnectMercadoPagoAccount(accountId);

      return res.json({ success: true, message: 'Conta desconectada com sucesso' });
      
    } catch (error) {
      appLogger.error('[CONTROLLER] Erro ao desconectar conta:', error);
      return res.status(500).json({ error: 'Erro ao desconectar conta' });
    }
  }
}
