import { getDbPool } from '../database';
import { R2Config } from '../utils/r2Client';

/**
 * Resolve a conta R2 (Cloudflare) usada para logos, anexos e documentos de uma empresa.
 *
 * Ordem de resolução:
 *  1. `company_settings.r2_settings` da própria empresa (accountId/accessKeyId/secretAccessKey/bucket);
 *  2. conta padrão da plataforma: primeira conta ativa de `r2_accounts` (menor `priority`,
 *     respeitando `max_storage_gb`).
 *
 * Sem nenhuma configuração a função lança erro e a rota que depende de R2 responde com falha;
 * o restante da aplicação continua funcionando.
 */

type R2AccountRow = {
  id: string;
  account_id: string;
  access_key_id: string;
  secret_access_key: string;
  bucket: string;
  public_base_url: string | null;
  endpoint: string | null;
};

function parseJsonObject(value: unknown): Record<string, any> {
  if (!value) return {};
  if (typeof value === 'object') return value as Record<string, any>;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function str(value: unknown): string {
  return String(value ?? '').trim();
}

async function getCompanyR2Settings(companyId: string): Promise<Record<string, any> | null> {
  const pool = getDbPool();
  const res = await pool.query('SELECT config_value FROM company_settings WHERE company_id = $1 AND setting_key = $2', [
    companyId,
    'r2_settings',
  ]);
  if (res.rows.length === 0) return null;
  return parseJsonObject(res.rows[0].config_value);
}

function isValidCompanyR2Settings(value: Record<string, any> | null): value is Record<string, any> {
  if (!value) return false;
  return !!(str(value.accountId) && str(value.accessKeyId) && str(value.secretAccessKey) && str(value.bucket));
}

function toConfig(row: R2AccountRow): R2Config {
  return {
    accountId: row.account_id,
    endpoint: row.endpoint || `https://${row.account_id}.r2.cloudflarestorage.com`,
    accessKeyId: row.access_key_id,
    secretAccessKey: row.secret_access_key,
    bucket: row.bucket,
    publicBaseUrl: row.public_base_url || undefined,
  };
}

export async function getCompanyR2Account(companyId: string): Promise<R2Config> {
  const pool = getDbPool();

  const company = await pool.query('SELECT 1 FROM "Company" WHERE id = $1', [companyId]);
  if (company.rows.length === 0) {
    throw new Error(`Empresa ${companyId} não encontrada`);
  }

  const settings = await getCompanyR2Settings(companyId);
  if (isValidCompanyR2Settings(settings)) {
    const accountId = str(settings.accountId);
    return {
      accountId,
      endpoint: str(settings.endpoint) || `https://${accountId}.r2.cloudflarestorage.com`,
      accessKeyId: str(settings.accessKeyId),
      secretAccessKey: str(settings.secretAccessKey),
      bucket: str(settings.bucket),
      publicBaseUrl: str(settings.publicBaseUrl) || undefined,
    };
  }

  const available = await pool.query<R2AccountRow>(
    `SELECT id, account_id, access_key_id, secret_access_key, bucket, public_base_url, endpoint
     FROM r2_accounts
     WHERE active = true
       AND (max_storage_gb IS NULL OR COALESCE(current_storage_bytes, 0) < (max_storage_gb::bigint * 1073741824))
     ORDER BY priority ASC, COALESCE(current_storage_bytes, 0) ASC
     LIMIT 1`
  );

  if (available.rows.length === 0) {
    throw new Error('Armazenamento R2 não configurado (defina r2_settings da empresa ou cadastre uma conta em r2_accounts).');
  }

  return toConfig(available.rows[0]);
}
