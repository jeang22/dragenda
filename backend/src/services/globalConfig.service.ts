import { getDbPool } from '../database';
import { appLogger } from '../infra/logger';

let cachedConfig: Record<string, unknown> | null = null;

export async function getGlobalAIConfig() {
  if (cachedConfig) return cachedConfig;

  const pool = getDbPool();
  const client = await pool.connect();
  try {
    const configResult = await client.query<{ value: unknown }>(
      "SELECT value FROM global_config WHERE key = 'ai_settings'"
    );
    if (configResult.rowCount === 0) {
      throw new Error("Configuração 'ai_settings' não encontrada em global_config");
    }
    const rawConfig = configResult.rows[0].value;
    const config = (() => {
      if (!rawConfig) return {} as Record<string, unknown>;
      if (typeof rawConfig === 'string') {
        try {
          return JSON.parse(rawConfig) as Record<string, unknown>;
        } catch (error) {
          appLogger.error('[globalConfig.service] Valor de ai_settings não é JSON válido');
          return {} as Record<string, unknown>;
        }
      }
      return rawConfig as Record<string, unknown>;
    })();

    // Tabela ai_models pode não existir em todos os ambientes — captura graciosamente.
    try {
      const modelsResult = await client.query<{
        model_id: string;
        type: string;
        api_key_source: string;
      }>(
        "SELECT model_id, type, api_key_source FROM ai_models WHERE enabled = true AND status = 'active' ORDER BY priority ASC"
      );
      (config as Record<string, unknown>).model_priority = modelsResult.rows.map((row) => ({
        id: row.model_id,
        type: row.type,
        api_key_source: row.api_key_source,
      }));
    } catch {
      // ai_models não existe neste banco — ignora, não é crítico
    }

    cachedConfig = config;
    return config;
  } catch (error) {
    appLogger.error('[globalConfig.service] Falha ao buscar configuração global de IA', error);
    return null;
  } finally {
    client.release();
  }
}

export function clearAIConfigCache() {
  cachedConfig = null;
}
