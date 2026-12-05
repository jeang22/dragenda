import fs from 'fs';
import path from 'path';

import { prisma } from '../../infra/prisma';
import { whatsappManager } from './whatsapp.manager';
import { appLogger } from '../../infra/logger';

const WHATSAPP_PROVIDER_KEY = 'whatsapp_provider';

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function getBaseAuthPath() {
  return process.env.WHATSAPP_AUTH_PATH || path.join(process.cwd(), 'data', 'whatsapp-sessions');
}

function listCompanyIdsFromAuthState(baseAuthPath: string): string[] {
  try {
    if (!fs.existsSync(baseAuthPath)) return [];
    const entries = fs.readdirSync(baseAuthPath, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory() && e.name.startsWith('company-'))
      .map((e) => e.name.replace(/^company-/, '').trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function hasCredsFile(baseAuthPath: string, companyId: string) {
  const sessionDir = path.join(baseAuthPath, `company-${companyId}`);
  const credsPath = path.join(sessionDir, 'creds.json');
  return fs.existsSync(credsPath);
}

async function getProvider(companyId: string): Promise<'baileys' | 'official'> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_PROVIDER_KEY } },
    select: { configValue: true },
  });
  const raw = String((row?.configValue as any)?.provider || '').trim().toLowerCase();
  return raw === 'official' ? 'official' : 'baileys';
}

async function isCompanyActive(companyId: string): Promise<boolean> {
  const row = await prisma.company.findUnique({ where: { id: companyId }, select: { active: true } });
  return !!row?.active;
}

async function connectEligibleCompaniesOnce() {
  const baseAuthPath = getBaseAuthPath();
  const ids = listCompanyIdsFromAuthState(baseAuthPath);
  if (ids.length === 0) return;

  for (const companyId of ids) {
    try {
      if (!hasCredsFile(baseAuthPath, companyId)) continue;

      if (!(await isCompanyActive(companyId))) continue;
      if ((await getProvider(companyId)) !== 'baileys') continue;

      await whatsappManager.connect(companyId);
      await sleep(350);
    } catch (err) {
      appLogger.warn('[whatsapp-auto-reconnect] connect failed', {
        companyId,
        error: err instanceof Error ? err.message : String(err),
      });
      await sleep(350);
    }
  }
}

let started = false;

export async function startWhatsAppAutoReconnect(): Promise<void> {
  if (started) return;
  started = true;

  const enabledRaw = String(process.env.WHATSAPP_AUTO_RECONNECT || '').trim();
  const enabled = enabledRaw === '' ? true : enabledRaw !== '0' && enabledRaw.toLowerCase() !== 'false';
  if (!enabled) {
    appLogger.log('[whatsapp-auto-reconnect] disabled via WHATSAPP_AUTO_RECONNECT');
    return;
  }

  const startDelayMs = Math.max(0, Math.min(120_000, Math.round(Number(process.env.WHATSAPP_AUTO_RECONNECT_START_DELAY_MS || 3000))));
  const intervalMs = Math.max(10_000, Math.min(10 * 60_000, Math.round(Number(process.env.WHATSAPP_AUTO_RECONNECT_INTERVAL_MS || 60_000))));

  setTimeout(() => {
    connectEligibleCompaniesOnce().catch((err) => {
      appLogger.warn('[whatsapp-auto-reconnect] initial run failed', err instanceof Error ? err.message : err);
    });

    // Periodicamente tenta conectar empresas que tenham estado salvo.
    setInterval(() => {
      connectEligibleCompaniesOnce().catch(() => undefined);
    }, intervalMs);
  }, startDelayMs);

  appLogger.log('[whatsapp-auto-reconnect] enabled', { startDelayMs, intervalMs });
}
