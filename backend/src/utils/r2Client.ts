import path from 'path';
import crypto from 'crypto';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { recordR2Operation } from '../infra/observability';

export type R2Config = {
  accountId?: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  bucket?: string;
  publicBaseUrl?: string;
};

function envOrUndefined(value?: string | null) {
  return value && value.length ? value : undefined;
}

export function resolveR2Config(overrides: R2Config = {}): R2Config {
  const accountId = overrides.accountId || process.env.R2_ACCOUNT_ID;
  const endpoint = overrides.endpoint || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : process.env.R2_ENDPOINT);
  return {
    accountId,
    endpoint,
    accessKeyId: overrides.accessKeyId || process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: overrides.secretAccessKey || process.env.R2_SECRET_ACCESS_KEY,
    bucket: overrides.bucket || process.env.R2_BUCKET,
    publicBaseUrl: overrides.publicBaseUrl || process.env.R2_PUBLIC_BASE_URL,
  };
}

function assertR2Config(config: R2Config) {
  if (!config.endpoint || !config.accessKeyId || !config.secretAccessKey || !config.bucket) {
    throw new Error('Configuração do Cloudflare R2 ausente. Defina endpoint, credenciais e bucket.');
  }
}

function buildClient(config: R2Config) {
  if (!config.accessKeyId || !config.secretAccessKey) return null;
  return new S3Client({
    endpoint: envOrUndefined(config.endpoint),
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    region: 'auto',
    forcePathStyle: true,
  });
}

function buildKey(companyId: string | undefined, folder: string | undefined, filename: string) {
  const safeCompany = (companyId || 'default').trim().toLowerCase();
  const safeFolder = folder ? folder.trim().replace(/[^a-zA-Z0-9/_-]/g, '') : 'uploads';
  return `${safeCompany}/${safeFolder}/${filename}`;
}

function buildFilename(originalName?: string) {
  const ext = path.extname(originalName || '.bin');
  const base = path.basename(originalName || 'file', ext).replace(/[^a-zA-Z0-9_-]/g, '') || 'file';
  const hash = crypto.randomBytes(8).toString('hex');
  return `${base}-${hash}${ext || ''}`;
}

function buildPublicUrl(config: R2Config, key: string) {
  if (config.publicBaseUrl) {
    return `${config.publicBaseUrl.replace(/\/$/, '')}/${key}`;
  }
  if (config.endpoint && config.bucket) {
    return `${config.endpoint.replace(/\/$/, '')}/${config.bucket}/${key}`;
  }
  return key;
}

export function destroyR2Body(body: unknown) {
  const stream = body as any;
  if (!stream || Buffer.isBuffer(stream) || typeof stream === 'string') return;

  try {
    if (typeof stream.destroy === 'function') {
      stream.destroy();
      return;
    }
  } catch {
    // ignore cleanup failures
  }

  try {
    if (typeof stream.cancel === 'function') {
      void stream.cancel();
    }
  } catch {
    // ignore cleanup failures
  }
}

function companyIdFromKey(key: string | undefined) {
  const first = String(key || '').split('/')[0] || '';
  return /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(first) ? first : 'unknown';
}

export async function uploadBuffer(params: {
  buffer: Buffer;
  contentType?: string;
  companyId?: string;
  folder?: string;
  filename?: string;
  r2Config?: R2Config;
  /** Sem ACL pública nem cache público (ex.: fotos de referência de orçamento). */
  private?: boolean;
}) {
  const config = resolveR2Config(params.r2Config);
  assertR2Config(config);
  const client = buildClient(config);
  if (!client) {
    throw new Error('Cliente R2 não inicializado. Verifique as credenciais.');
  }
  if (!Buffer.isBuffer(params.buffer)) {
    throw new Error('Buffer inválido para upload');
  }

  const finalFilename = params.filename || buildFilename(params.filename);
  const key = buildKey(params.companyId, params.folder, finalFilename);
  const startedAt = Date.now();

  try {
    await client.send(
      new PutObjectCommand({
        Bucket: config.bucket!,
        Key: key,
        Body: params.buffer,
        ContentType: params.contentType || 'application/octet-stream',
        ...(params.private
          ? { CacheControl: 'private, max-age=0, no-store' }
          : { ACL: 'public-read' as const, CacheControl: 'public, max-age=31536000, immutable' }), // Cache por 1 ano
      }),
    );
    recordR2Operation({
      companyId: params.companyId || companyIdFromKey(key),
      operation: 'upload',
      status: 'success',
      bytes: params.buffer.length,
      durationMs: Date.now() - startedAt,
    });
  } catch (error) {
    recordR2Operation({
      companyId: params.companyId || companyIdFromKey(key),
      operation: 'upload',
      status: 'error',
      bytes: params.buffer.length,
      durationMs: Date.now() - startedAt,
    });
    throw error;
  }

  return { key, url: buildPublicUrl(config, key) };
}

export async function headObject(params: { key: string; r2Config?: R2Config; range?: string }) {
  const config = resolveR2Config(params.r2Config);
  assertR2Config(config);
  const client = buildClient(config);
  if (!client) {
    throw new Error('Cliente R2 nao inicializado. Verifique as credenciais.');
  }

  const key = String(params.key || '').trim();
  if (!key) {
    throw new Error('Key invalida.');
  }

  const range = params.range ? String(params.range).trim() : undefined;
  const startedAt = Date.now();

  try {
    const response = await client.send(
      new HeadObjectCommand({
        Bucket: config.bucket!,
        Key: key,
        ...(range ? { Range: range } : {}),
      }),
    );
    recordR2Operation({
      companyId: companyIdFromKey(key),
      operation: 'head',
      status: 'success',
      bytes: Number(response.ContentLength || 0) || undefined,
      durationMs: Date.now() - startedAt,
    });
    return response;
  } catch (error) {
    recordR2Operation({
      companyId: companyIdFromKey(key),
      operation: 'head',
      status: 'error',
      durationMs: Date.now() - startedAt,
    });
    throw error;
  }
}

export async function getObject(params: { key: string; r2Config?: R2Config; range?: string }) {
  const config = resolveR2Config(params.r2Config);
  assertR2Config(config);
  const client = buildClient(config);
  if (!client) {
    throw new Error('Cliente R2 não inicializado. Verifique as credenciais.');
  }

  const key = String(params.key || '').trim();
  if (!key) {
    throw new Error('Key inválida.');
  }

  const range = params.range ? String(params.range).trim() : undefined;
  const startedAt = Date.now();

  try {
    const response = await client.send(
      new GetObjectCommand({
        Bucket: config.bucket!,
        Key: key,
        ...(range ? { Range: range } : {}),
      }),
    );
    recordR2Operation({
      companyId: companyIdFromKey(key),
      operation: 'download',
      status: 'success',
      bytes: Number(response.ContentLength || 0) || undefined,
      durationMs: Date.now() - startedAt,
    });
    return response;
  } catch (error) {
    recordR2Operation({
      companyId: companyIdFromKey(key),
      operation: 'download',
      status: 'error',
      durationMs: Date.now() - startedAt,
    });
    throw error;
  }
}

export async function deleteObject(key?: string, r2Config?: R2Config) {
  if (!key) return;
  const config = resolveR2Config(r2Config);
  assertR2Config(config);
  const client = buildClient(config);
  if (!client) {
    throw new Error('Cliente R2 não inicializado.');
  }
  const startedAt = Date.now();
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: config.bucket!,
        Key: key,
      }),
    );
    recordR2Operation({ companyId: companyIdFromKey(key), operation: 'delete', status: 'success', durationMs: Date.now() - startedAt });
  } catch (error) {
    recordR2Operation({ companyId: companyIdFromKey(key), operation: 'delete', status: 'error', durationMs: Date.now() - startedAt });
    throw error;
  }
}

export async function deleteByPrefix(prefix: string, r2Config?: R2Config) {
  if (!prefix) return 0;
  const config = resolveR2Config(r2Config);
  assertR2Config(config);
  const client = buildClient(config);
  if (!client) {
    throw new Error('Cliente R2 não inicializado.');
  }

  let deleted = 0;
  let token: string | undefined;
  const startedAt = Date.now();

  try {
    do {
      const listResponse = await client.send(
        new ListObjectsV2Command({
          Bucket: config.bucket!,
          Prefix: prefix,
          ContinuationToken: token,
          MaxKeys: 1000,
        }),
      );

      const objects = (listResponse.Contents || [])
        .map((content) => (content.Key ? { Key: content.Key } : null))
        .filter(Boolean) as { Key: string }[];

      if (objects.length) {
        await client.send(
          new DeleteObjectsCommand({
            Bucket: config.bucket!,
            Delete: { Objects: objects, Quiet: true },
          }),
        );
        deleted += objects.length;
      }

      token = listResponse.IsTruncated ? listResponse.NextContinuationToken : undefined;
    } while (token);
    recordR2Operation({ companyId: companyIdFromKey(prefix), operation: 'delete', status: 'success', durationMs: Date.now() - startedAt });
  } catch (error) {
    recordR2Operation({ companyId: companyIdFromKey(prefix), operation: 'delete', status: 'error', durationMs: Date.now() - startedAt });
    throw error;
  }

  return deleted;
}

export { buildPublicUrl };
