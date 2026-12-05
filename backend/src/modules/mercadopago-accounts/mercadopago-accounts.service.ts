/**
 * ============================================
 * IGREJA PAYMENTS SERVICE
 * ============================================
 * Serviço de pagamentos para igrejas
 */

import axios from 'axios';
import { randomUUID } from 'crypto';
import { getDbPool } from '../../database';
import type {
  CreateIgrejaPaymentRequest,
  IgrejaPaymentResult,
  MercadoPagoOAuthTokens,
  MercadoPagoAccountData,
  PaymentStatusType,
  WebhookProcessingResult,
  MercadoPagoWebhookPayload
} from './mercadopago-accounts.types';
import { appLogger } from '../../infra/logger';

const parseConfig = (raw: unknown) => {
  if (!raw) return {} as any;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch (error) {
      throw new Error('Configuração OAuth inválida em global_config (valor não é um JSON válido)');
    }
  }
  return raw as any;
};

const loadOAuthConfig = async (pool: any) => {
  const primary = await pool.query(
    `SELECT value FROM global_config WHERE key = 'mercado_pago_oauth'`
  );

  const primaryConfig = parseConfig(primary.rows?.[0]?.value);
  if (primaryConfig?.client_id && primaryConfig?.client_secret) return primaryConfig;

  const fallback = await pool.query(
    `SELECT value FROM global_config WHERE key = 'ai_settings'`
  );

  const aiConfig = parseConfig(fallback.rows?.[0]?.value);
  const splitCfg = aiConfig?.payment_gateways?.mercado_pago_split;

  if (splitCfg?.client_id && splitCfg?.client_secret) {
    return {
      client_id: splitCfg.client_id,
      client_secret: splitCfg.client_secret,
    };
  }

  const splitRow = await pool.query(
    `SELECT value FROM global_config WHERE key = 'mercado_pago_split'`
  );
  const splitValue = parseConfig(splitRow.rows?.[0]?.value);
  if (splitValue?.client_id && splitValue?.client_secret) {
    return {
      client_id: splitValue.client_id,
      client_secret: splitValue.client_secret,
    };
  }

  if (process.env.MP_CLIENT_ID && process.env.MP_CLIENT_SECRET) {
    return {
      client_id: process.env.MP_CLIENT_ID,
      client_secret: process.env.MP_CLIENT_SECRET,
    };
  }

  return primaryConfig;
};

export class MercadoPagoAccountsService {
  
  /**
   * Lista todas as contas Mercado Pago de uma empresa
   */
  async listMercadoPagoAccounts(companyId: string): Promise<MercadoPagoAccountData[]> {
    const pool = getDbPool();
    
    const result = await pool.query(
      `SELECT * FROM mercado_pago_accounts 
       WHERE company_id = $1 AND active = true 
       ORDER BY created_at DESC`,
      [companyId]
    );

    return result.rows.map(row => ({
      id: row.id,
      companyId: row.company_id,
      accessToken: row.access_token,
      refreshToken: row.refresh_token,
      publicKey: row.public_key,
      collectorId: row.collector_id,
      nickname: row.nickname,
      liveMode: row.live_mode,
      active: row.active,
      rawOauthResponse: row.raw_oauth_response,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));
  }

  /**
   * Busca uma conta específica do Mercado Pago
   */
  async getMercadoPagoAccount(accountId: string): Promise<MercadoPagoAccountData | null> {
    const pool = getDbPool();
    
    const result = await pool.query(
      'SELECT * FROM mercado_pago_accounts WHERE id = $1',
      [accountId]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      companyId: row.company_id,
      accessToken: row.access_token,
      refreshToken: row.refresh_token,
      publicKey: row.public_key,
      collectorId: row.collector_id,
      active: row.active,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  /**
   * Salva tokens OAuth do Mercado Pago
   */
  async saveMercadoPagoAccount(
    companyId: string,
    tokens: MercadoPagoOAuthTokens
  ): Promise<MercadoPagoAccountData> {
    const pool = getDbPool();

    // Nem sempre o banco tem DEFAULT em `id`, então geramos aqui.
    const id = randomUUID();
    const result = await pool.query(
      `INSERT INTO mercado_pago_accounts (
        id, company_id, access_token, refresh_token, public_key, collector_id, active, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      ON CONFLICT (company_id) 
      DO UPDATE SET 
        access_token = EXCLUDED.access_token,
        refresh_token = EXCLUDED.refresh_token,
        public_key = EXCLUDED.public_key,
        collector_id = EXCLUDED.collector_id,
        active = true,
        updated_at = CURRENT_TIMESTAMP
      RETURNING *`,
      [
        id,
        companyId,
        tokens.access_token,
        tokens.refresh_token,
        tokens.public_key,
        String(tokens.user_id),
        true // active
      ]
    );

    appLogger.log('[IGREJA-PAYMENTS] Conta MP salva:', {
      companyId,
      collectorId: tokens.user_id,
      hasRefreshToken: !!tokens.refresh_token
    });

    const row = result.rows[0];
    return {
      id: row.id,
      companyId: row.company_id,
      accessToken: row.access_token,
      refreshToken: row.refresh_token,
      publicKey: row.public_key,
      collectorId: row.collector_id,
      active: row.active,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  /**
   * Renova o access token do Mercado Pago
   */
  async refreshMercadoPagoToken(accountId: string): Promise<void> {
    const pool = getDbPool();
    
    const account = await this.getMercadoPagoAccount(accountId);
    if (!account) {
      throw new Error('Conta Mercado Pago não encontrada');
    }

    // Busca credenciais OAuth da aplicação (global_config) com fallback
    const oauthConfig = await loadOAuthConfig(pool);
    const { client_id, client_secret } = oauthConfig || {};

    if (!client_id || !client_secret) {
      throw new Error('Client ID/Secret do Mercado Pago não configurados');
    }

    // Renova o token
    const response = await axios.post('https://api.mercadopago.com/oauth/token', {
      grant_type: 'refresh_token',
      client_id,
      client_secret,
      refresh_token: account.refreshToken
    });

    const newTokens = response.data;
    const expiresAt = new Date(Date.now() + newTokens.expires_in * 1000);

    // Atualiza no banco
    await pool.query(
      `UPDATE mercado_pago_accounts 
       SET access_token = $1, 
           refresh_token = $2,
           expires_at = $3,
           updated_at = NOW()
       WHERE id = $4`,
      [newTokens.access_token, newTokens.refresh_token || account.refreshToken, expiresAt, accountId]
    );

    appLogger.log(`[IGREJA-PAYMENTS] Token renovado para conta ${accountId}`);
  }

  /**
   * Desconecta uma conta do Mercado Pago
   */
  async disconnectMercadoPagoAccount(accountId: string): Promise<void> {
    const pool = getDbPool();
    
    await pool.query(
      'UPDATE mercado_pago_accounts SET active = false, updated_at = NOW() WHERE id = $1',
      [accountId]
    );

    // Log da ação
    const account = await this.getMercadoPagoAccount(accountId);
    if (account) {
      await pool.query(
        `INSERT INTO mp_oauth_logs (company_id, account_id, action, success)
         VALUES ($1, $2, $3, $4)`,
        [account.companyId, accountId, 'disconnect', true]
      );
    }

    appLogger.log(`[IGREJA-PAYMENTS] Conta ${accountId} desconectada`);
  }
}
