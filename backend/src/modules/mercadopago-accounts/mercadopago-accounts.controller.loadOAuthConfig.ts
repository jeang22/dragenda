import { appLogger } from '../../infra/logger';

export const parseConfig = (raw: unknown) => {
  if (!raw) return {} as any;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch (err) {
      appLogger.warn('[IGREJA-PAYMENTS] Falha ao parsear config global:', err);
      return {} as any;
    }
  }
  return raw as any;
};
export const loadOAuthConfig = async (pool: any) => {
  // Prioriza a chave dedicada
  const primary = await pool.query(
    `SELECT value FROM global_config WHERE key = 'mercado_pago_oauth'`
  );

  const primaryConfig = parseConfig(primary.rows?.[0]?.value);
  if (primaryConfig?.client_id && primaryConfig?.client_secret) {
    return primaryConfig;
  }

  // Fallback para credenciais já usadas no split
  const fallback = await pool.query(
    `SELECT value FROM global_config WHERE key = 'ai_settings'`
  );

  const aiConfig = parseConfig(fallback.rows?.[0]?.value);
  const splitCfg = aiConfig?.payment_gateways?.mercado_pago_split;

  if (splitCfg?.client_id && splitCfg?.client_secret) {
    return {
      client_id: splitCfg.client_id,
      client_secret: splitCfg.client_secret
    };
  }

  // Fallback direto se existir chave separada mercado_pago_split
  const splitRow = await pool.query(
    `SELECT value FROM global_config WHERE key = 'mercado_pago_split'`
  );
  const splitValue = parseConfig(splitRow.rows?.[0]?.value);
  if (splitValue?.client_id && splitValue?.client_secret) {
    return {
      client_id: splitValue.client_id,
      client_secret: splitValue.client_secret
    };
  }

   // Fallback final: variáveis de ambiente
   if (process.env.MP_CLIENT_ID && process.env.MP_CLIENT_SECRET) {
     return {
       client_id: process.env.MP_CLIENT_ID,
       client_secret: process.env.MP_CLIENT_SECRET
     };
   }

  return primaryConfig;
};
