import path from 'path';
import fs from 'fs';
import qrcode from 'qrcode';
import axios from 'axios';
import { prisma } from '../../infra/prisma';
import { incrementMetric, recordWhatsAppUsage } from '../../infra/observability';
import {
  notifyAdminWhatsAppLoggedOut,
  patchBaileysSessionHealth,
} from './whatsappSessionHealth.service';
import { dispatchWhatsAppInboundMessage } from './whatsappInboundDispatcher.service';
import { getOpenQuote } from '../agenda-quotes/agendaQuotes.service';
import { appLogger } from '../../infra/logger';
import { ConnectionState, WhatsAppRuntimeStatus } from './whatsapp.manager.types';
import { maskJidForLog, maskPhoneForLog, normalizeJidToPhone } from './whatsapp.manager.maskJidForLog';
import { getMemory } from './whatsapp.manager.getMemory';
import { safeCopyFile, safeRename } from './whatsapp.manager.safeRename';
import { estimateWhatsAppContentBytes, extractSingleR2DocLinkForAutoSend, getWhatsAppContentType, isSocketReady, normalizePhoneToJid, previewForLog, safeReadJsonFile, safeUnlink, shouldLogPii, sleep, unwrapBaileysMessage } from './whatsapp.manager.shared';
export type { WhatsAppRuntimeStatus } from './whatsapp.manager.types';

/**
 * CLASSE PRINCIPAL: Gerenciador Multi-Empresa
 */
export class WhatsAppManager {
  // Mapa para armazenar os sockets de cada empresa: Map<companyId, socket>
  private sessions = new Map<string, any>();
  private qrCodes = new Map<string, string>();
  private qrDataUrlCache = new Map<string, { qr: string; dataUrl: string; at: number }>();
  private qrRenderInFlight = new Map<string, Promise<void>>();
  private connections = new Map<string, string>();
  private connectedAtMsByCompany = new Map<string, number>();
  private phones = new Map<string, string>();
  private lastErrors = new Map<string, string>();

  // When Baileys can't decrypt a message it may emit an upsert with an empty `message`.
  // Later, it can emit a retried/decrypted copy with the SAME messageId.
  // If we dedupe the placeholder, we would drop the real message and never process media.
  private pendingUndecryptedInboundFallback = new Map<string, { at: number; timer: NodeJS.Timeout }>();

  // Anti-spam for Dr Obras group onboarding messages.
  // Cache de subject do grupo para evitar chamar groupMetadata() em toda mensagem.
  private groupSubjectCache = new Map<string, { subject: string; at: number }>();

  private connectingStates = new Map<string, boolean>();

  private async getGroupSubjectWithCache(companyId: string, groupIdRaw: string): Promise<string | undefined> {
    const groupId = String(groupIdRaw || '').trim();
    if (!groupId || !/@g\.us$/i.test(groupId) || groupId === '@g.us') return undefined;

    const ttlMsRaw = String(process.env.WHATSAPP_GROUP_SUBJECT_CACHE_TTL_MS || '').trim();
    const ttlMsParsed = ttlMsRaw ? Number(ttlMsRaw) : 10 * 60_000;
    const ttlMs = Math.max(5_000, Math.min(24 * 60 * 60_000, Number.isFinite(ttlMsParsed) ? ttlMsParsed : 10 * 60_000));

    const cached = this.groupSubjectCache.get(groupId);
    if (cached && Date.now() - cached.at < ttlMs) return cached.subject;

    const timeoutRaw = String(process.env.WHATSAPP_GROUP_METADATA_TIMEOUT_MS || '').trim();
    const timeoutParsed = timeoutRaw ? Number(timeoutRaw) : 1500;
    const timeoutMs = Math.max(300, Math.min(10_000, Number.isFinite(timeoutParsed) ? timeoutParsed : 1500));

    try {
      const sock = this.sessions.get(companyId);
      const meta = await Promise.race([
        sock?.groupMetadata?.(groupId),
        new Promise((_, reject) => setTimeout(() => reject(new Error('groupMetadata timeout')), timeoutMs)),
      ]);
      const subject = String((meta as any)?.subject || '').trim();
      if (!subject) return undefined;
      this.groupSubjectCache.set(groupId, { subject, at: Date.now() });
      return subject;
    } catch {
      return cached?.subject;
    }
  }

  private lastOutboundByCompanyPhone = new Map<string, Map<string, { text: string; at: number }>>();

  // Evita respostas duplicadas quando o Baileys emite eventos repetidos
  // ou quando chegam mensagens em sequência muito rápida (concorrência).
  private inboundQueues = new Map<string, Promise<void>>();
  private recentInboundMessageIds = new Map<string, number>();
  private recentInboundFingerprints = new Map<string, number>();

  private outboundDebugOrderByCompany = new Map<string, string[]>();
  private outboundDebugByIdByCompany = new Map<
    string,
    Map<
      string,
      {
        messageId: string;
        jid: string;
        to: string;
        createdAt: string;
        updatedAt?: string;
        status?: any;
        receipt?: any;
        lastAckLogKey?: string;
        origin?: 'server' | 'unknown';
      }
    >
  >();

  // Cache de mensagens enviadas para suportar "retry receipts" (quando o cliente recebe
  // "Aguardando mensagem..." por falha de decrypt e pede reenvio do payload original).
  private outboundMessageCacheByCompany = new Map<
    string,
    {
      byKey: Map<string, { message: any; at: number }>;
      byId: Map<string, { message: any; at: number }>;
    }
  >();

  // Baileys usa isso para controlar quantas vezes um cliente pediu "retry".
  // Uma implementação simples tipo NodeCache (sem dependência externa) já ajuda.
  private msgRetryCounterCacheByCompany = new Map<
    string,
    {
      get: (key: string) => any;
      set: (key: string, value: any, ttlSeconds?: number) => boolean;
      del: (key: string) => number;
      flushAll: () => void;
    }
  >();
  
  private baileys: any | null = null;
  private readonly baseAuthPath: string;

  private reconnectTimers = new Map<string, NodeJS.Timeout>();
  private reconnectAttempts = new Map<string, number>();

  // Prevent multiple node processes (or multiple calls) from connecting the same company session concurrently.
  // This is a common cause of Baileys "conflict replaced" (code 440).
  private sessionLockPathByCompany = new Map<string, string>();

  // When WA replaces the connection (ex: another instance logged in), reconnecting immediately causes loops.
  // We suppress further connect attempts for a cooldown window.
  private reconnectSuppressedUntilByCompany = new Map<string, number>();

  // When connection transitions to "open", Baileys/WA may still be finishing internal handshakes.
  // If we send immediately, some environments see frequent 408 "Timed Out".
  private sendNotBeforeByCompany = new Map<string, number>();

  constructor() {
    // Pasta base onde todas as sessões serão salvas
    this.baseAuthPath = process.env.WHATSAPP_AUTH_PATH || path.join(process.cwd(), 'data', 'whatsapp-sessions');
    if (!fs.existsSync(this.baseAuthPath)) {
      fs.mkdirSync(this.baseAuthPath, { recursive: true });
    }
  }

  private getPostOpenStabilizeMs() {
    const raw = String(process.env.WHATSAPP_POST_OPEN_STABILIZE_MS || '').trim();
    const n = raw ? Number(raw) : 3000;
    if (!Number.isFinite(n)) return 3000;
    return Math.max(0, Math.min(30_000, Math.round(n)));
  }

  private getSendReadyTimeoutMs() {
    const raw = String(process.env.WHATSAPP_SEND_READY_TIMEOUT_MS || '').trim();
    const n = raw ? Number(raw) : 10_000;
    if (!Number.isFinite(n)) return 10_000;
    return Math.max(500, Math.min(60_000, Math.round(n)));
  }

  private getKeepAliveIntervalMs() {
    const raw = String(process.env.WHATSAPP_KEEPALIVE_INTERVAL_MS || '').trim();
    const n = raw ? Number(raw) : 20_000;
    if (!Number.isFinite(n)) return 20_000;
    return Math.max(5_000, Math.min(120_000, Math.round(n)));
  }

  private getMarkOnlineOnConnect() {
    const raw = String(process.env.WHATSAPP_MARK_ONLINE_ON_CONNECT || '').trim().toLowerCase();
    if (!raw) return true;
    return raw !== '0' && raw !== 'false' && raw !== 'no';
  }

  private isTimeoutLikeError(e: any) {
    const msg = String(e?.message || '').toLowerCase();
    const statusCode = Number(e?.output?.statusCode || e?.data?.output?.statusCode || e?.statusCode);
    return msg.includes('timed out') || statusCode === 408;
  }

  private async waitForSocketStabilized(companyId: string) {
    const timeoutMs = this.getSendReadyTimeoutMs();
    const pollMs = 250;
    const start = Date.now();

    while (Date.now() - start < timeoutMs) {
      const conn = this.connections.get(companyId);
      const sock = this.sessions.get(companyId);
      const notBefore = this.sendNotBeforeByCompany.get(companyId) || 0;

      if (conn === 'open' && isSocketReady(sock) && Date.now() >= notBefore) {
        return;
      }

      await sleep(pollMs);
    }

    const conn = this.connections.get(companyId);
    const sock = this.sessions.get(companyId);
    const notBefore = this.sendNotBeforeByCompany.get(companyId) || 0;
    const waitLeftMs = Math.max(0, notBefore - Date.now());

    throw new Error(
      `WhatsApp da empresa ${companyId} não estabilizou a tempo (conn=${conn || 'unknown'}, hasUser=${isSocketReady(sock)}, waitLeftMs=${waitLeftMs}).`
    );
  }

  private async sendMessageWithRetry(companyId: string, jid: string, content: any, opts?: { maxAttempts?: number }) {
    // Trava de segurança para testes: com WHATSAPP_SEND_ALLOWLIST (números separados por vírgula) só sai
    // mensagem para esses números. Evita que dados de demonstração disparem para pessoas reais.
    const allow = String(process.env.WHATSAPP_SEND_ALLOWLIST || '').split(',').map((v) => v.replace(/\D/g, '')).filter(Boolean);
    if (allow.length > 0 && jid.endsWith('@s.whatsapp.net')) {
      const digits = jid.split('@')[0].replace(/\D/g, '');
      // compara pelos 8 últimos dígitos: ignora DDI/DDD e o nono dígito
      if (!allow.some((n) => n.slice(-8) === digits.slice(-8))) {
        appLogger.warn('[whatsapp] envio bloqueado pela WHATSAPP_SEND_ALLOWLIST', { companyId, to: `***${digits.slice(-4)}` });
        throw new Error('Envio bloqueado: número fora da lista de testes (WHATSAPP_SEND_ALLOWLIST).');
      }
    }
    const maxAttempts = Math.max(1, Math.min(5, Math.round(Number(opts?.maxAttempts ?? 3) || 3)));
    let lastErr: any = null;
    const contentType = getWhatsAppContentType(content);
    const contentBytes = estimateWhatsAppContentBytes(content);

    const sendTimeoutRaw = String(process.env.WHATSAPP_SEND_MESSAGE_TIMEOUT_MS || '').trim();
    const sendTimeoutParsed = sendTimeoutRaw ? Number(sendTimeoutRaw) : 20_000;
    const sendTimeoutMs = Math.max(2_000, Math.min(120_000, Number.isFinite(sendTimeoutParsed) ? sendTimeoutParsed : 20_000));

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await this.waitForSocketStabilized(companyId);
        const sock = this.getSock(companyId);
        const sendPromise = sock.sendMessage(jid, content);
        const result = await Promise.race([
          sendPromise,
          new Promise((_, reject) => setTimeout(() => reject(new Error('sendMessage timed out')), sendTimeoutMs)),
        ]);
        recordWhatsAppUsage({
          companyId,
          direction: 'outbound',
          provider: 'baileys',
          type: contentType,
          status: 'success',
          bytes: contentBytes,
        });
        return result;
      } catch (e: any) {
        lastErr = e;

        const isTimeout = this.isTimeoutLikeError(e);
        if (!isTimeout || attempt >= maxAttempts) {
          recordWhatsAppUsage({
            companyId,
            direction: 'outbound',
            provider: 'baileys',
            type: contentType,
            status: 'error',
            bytes: contentBytes,
          });
          throw e;
        }

        const backoffMs = Math.min(10_000, 1200 * attempt);
        appLogger.warn('[WhatsAppManager] sendMessage timeout; retrying', {
          companyId,
          attempt,
          maxAttempts,
          backoffMs,
          error: e instanceof Error ? e.message : String(e),
        });
        await sleep(backoffMs);
      }
    }

    throw lastErr || new Error('Falha ao enviar mensagem.');
  }

  private isProcessAlive(pid: number) {
    if (!Number.isFinite(pid) || pid <= 0) return false;
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  }

  private acquireSessionLock(companyId: string, sessionDir: string) {
    const lockPath = path.join(sessionDir, 'session.lock.json');
    const now = Date.now();
    const ttlMs = Math.max(30_000, Math.min(30 * 60_000, Number(process.env.WHATSAPP_SESSION_LOCK_TTL_MS) || 5 * 60_000));

    // Already locked by this process.
    const currentLock = this.sessionLockPathByCompany.get(companyId);
    if (currentLock === lockPath) return true;

    const payload = { pid: process.pid, startedAt: new Date().toISOString(), acquiredAtMs: now };

    try {
      const fd = fs.openSync(lockPath, 'wx');
      try {
        fs.writeFileSync(fd, JSON.stringify(payload, null, 2), 'utf-8');
      } finally {
        fs.closeSync(fd);
      }
      this.sessionLockPathByCompany.set(companyId, lockPath);
      return true;
    } catch (err: any) {
      if (err?.code !== 'EEXIST') {
        appLogger.warn('[WhatsAppManager] session lock create failed', { companyId, lockPath, error: err?.message || String(err) });
        // Fail-open: do not block connection if filesystem lock is not available.
        return true;
      }

      // Lock exists: check if stale.
      const existing = safeReadJsonFile(lockPath) || {};
      const existingPid = Number(existing?.pid);
      const stat = (() => {
        try { return fs.statSync(lockPath); } catch { return null; }
      })();
      const ageMs = stat ? now - stat.mtimeMs : Number.POSITIVE_INFINITY;

      const alive = this.isProcessAlive(existingPid);
      const stale = !alive || ageMs > ttlMs;

      if (!stale) {
        appLogger.warn('[WhatsAppManager] session lock held by another process; skipping connect', { companyId, lockPid: existingPid, ageMs: Math.round(ageMs) });
        return false;
      }

      const suffix = new Date().toISOString().replace(/[:.]/g, '-');
      safeRename(lockPath, path.join(sessionDir, `session.lock.stale.${suffix}.json`));

      // Retry once after staling.
      try {
        const fd = fs.openSync(lockPath, 'wx');
        try {
          fs.writeFileSync(fd, JSON.stringify(payload, null, 2), 'utf-8');
        } finally {
          fs.closeSync(fd);
        }
        this.sessionLockPathByCompany.set(companyId, lockPath);
        return true;
      } catch {
        appLogger.warn('[WhatsAppManager] session lock retry failed; skipping connect', { companyId, lockPath });
        return false;
      }
    }
  }

  private releaseSessionLock(companyId: string, sessionDir?: string) {
    const lockPath = this.sessionLockPathByCompany.get(companyId) || (sessionDir ? path.join(sessionDir, 'session.lock.json') : '');
    if (!lockPath) return;
    try {
      const existing = safeReadJsonFile(lockPath);
      const pid = Number(existing?.pid);
      // Only remove if we own it (or it's invalid).
      if (!pid || pid === process.pid) {
        safeUnlink(lockPath);
      }
    } catch {
      // ignore
    }
    this.sessionLockPathByCompany.delete(companyId);
  }

  private getMsgRetryCounterCache(companyId: string) {
    const existing = this.msgRetryCounterCacheByCompany.get(companyId);
    if (existing) return existing;

    const store = new Map<string, { value: any; expiresAt?: number }>();
    const cache = {
      get: (key: string) => {
        const k = String(key || '');
        const hit = store.get(k);
        if (!hit) return undefined;
        if (hit.expiresAt != null && Date.now() > hit.expiresAt) {
          store.delete(k);
          return undefined;
        }
        return hit.value;
      },
      set: (key: string, value: any, ttlSeconds?: number) => {
        const k = String(key || '');
        const ttl = ttlSeconds != null ? Number(ttlSeconds) : undefined;
        const expiresAt = Number.isFinite(ttl) && (ttl as number) > 0 ? Date.now() + (ttl as number) * 1000 : undefined;
        store.set(k, { value, expiresAt });
        // cap simples para não crescer sem limite
        if (store.size > 5000) {
          const entries = Array.from(store.entries());
          for (let i = 0; i < 1000 && i < entries.length; i++) store.delete(entries[i][0]);
        }
        return true;
      },
      del: (key: string) => {
        const k = String(key || '');
        const existed = store.delete(k);
        return existed ? 1 : 0;
      },
      flushAll: () => {
        store.clear();
      },
    };

    this.msgRetryCounterCacheByCompany.set(companyId, cache);
    return cache;
  }

  private getOutboundMessageCache(companyId: string) {
    const existing = this.outboundMessageCacheByCompany.get(companyId);
    if (existing) return existing;
    const created = { byKey: new Map<string, { message: any; at: number }>(), byId: new Map<string, { message: any; at: number }>() };
    this.outboundMessageCacheByCompany.set(companyId, created);
    return created;
  }

  private pruneOutboundMessageCache(companyId: string) {
    const cache = this.outboundMessageCacheByCompany.get(companyId);
    if (!cache) return;

    const ttlMsRaw = process.env.WHATSAPP_OUTBOUND_MESSAGE_CACHE_TTL_MS;
    const ttlMs = ttlMsRaw != null ? Number(ttlMsRaw) : 12 * 60 * 60 * 1000;
    const now = Date.now();

    const maxItemsRaw = process.env.WHATSAPP_OUTBOUND_MESSAGE_CACHE_MAX;
    const maxItems = maxItemsRaw != null ? Math.max(50, Math.round(Number(maxItemsRaw) || 800)) : 800;

    for (const [k, v] of cache.byKey.entries()) {
      if (!v || (Number.isFinite(ttlMs) && ttlMs > 0 && now - v.at > ttlMs)) cache.byKey.delete(k);
    }
    for (const [id, v] of cache.byId.entries()) {
      if (!v || (Number.isFinite(ttlMs) && ttlMs > 0 && now - v.at > ttlMs)) cache.byId.delete(id);
    }

    // Best-effort cap de tamanho (evita crescer sem limite)
    if (cache.byId.size > maxItems) {
      const entries = Array.from(cache.byId.entries()).sort((a, b) => a[1].at - b[1].at);
      const drop = entries.slice(0, Math.max(0, entries.length - maxItems));
      for (const [id] of drop) cache.byId.delete(id);
    }
    if (cache.byKey.size > maxItems * 2) {
      const entries = Array.from(cache.byKey.entries()).sort((a, b) => a[1].at - b[1].at);
      const drop = entries.slice(0, Math.max(0, entries.length - maxItems * 2));
      for (const [k] of drop) cache.byKey.delete(k);
    }
  }

  private cacheOutboundMessage(companyId: string, result: any) {
    try {
      const key = (result as any)?.key;
      const message = (result as any)?.message;
      const id = String(key?.id || '').trim();
      const remoteJid = String(key?.remoteJid || '').trim();
      if (!id || !message) return;

      const cache = this.getOutboundMessageCache(companyId);
      const at = Date.now();
      cache.byId.set(id, { message, at });
      if (remoteJid) cache.byKey.set(`${remoteJid}:${id}`, { message, at });

      this.pruneOutboundMessageCache(companyId);
    } catch {
      // ignore
    }
  }

  private enqueueInbound(key: string, task: () => Promise<void>) {
    const prev = this.inboundQueues.get(key) || Promise.resolve();

    const debugQueue =
      String(process.env.WHATSAPP_DEBUG_INBOUND_QUEUE || '').trim() === '1' ||
      String(process.env.WHATSAPP_DEBUG_GROUP_EVENTS || '').trim() === '1';
    if (debugQueue) {
      appLogger.info('[WhatsAppManager] inbound queue: scheduled', {
        key,
        activeKeys: this.inboundQueues.size,
      });
    }

    const timeoutMsRaw = String(process.env.WHATSAPP_INBOUND_TASK_TIMEOUT_MS || '').trim();
    const timeoutMsParsed = timeoutMsRaw ? Number(timeoutMsRaw) : 45_000;
    const timeoutMs = Math.max(5_000, Math.min(5 * 60_000, Number.isFinite(timeoutMsParsed) ? timeoutMsParsed : 45_000));

    const next = prev
      .catch(() => undefined)
      .then(async () => {
        const startedAt = Date.now();
        let timedOut = false;

        const timeoutPromise = new Promise<void>((resolve) =>
          setTimeout(() => {
            timedOut = true;
            resolve();
          }, timeoutMs)
        );

        if (debugQueue) {
          appLogger.info('[WhatsAppManager] inbound queue: start', { key });
        }

        await Promise.race([task(), timeoutPromise]);

        if (debugQueue) {
          appLogger.info('[WhatsAppManager] inbound queue: done', { key, elapsedMs: Date.now() - startedAt, timedOut });
        }

        if (timedOut) {
          appLogger.warn('[WhatsAppManager] inbound task timeout; releasing queue', {
            key,
            timeoutMs,
            elapsedMs: Date.now() - startedAt,
          });
        }
      })
      .catch((err) => {
        appLogger.warn('[WhatsAppManager] inbound task failed', { key, err: err instanceof Error ? err.message : String(err) });
      })
      .finally(() => {
        if (this.inboundQueues.get(key) === next) this.inboundQueues.delete(key);
      });
    this.inboundQueues.set(key, next);
    return next;
  }

  private clearReconnectTimer(companyId: string) {
    const t = this.reconnectTimers.get(companyId);
    if (t) {
      clearTimeout(t);
      this.reconnectTimers.delete(companyId);
    }
  }

  private scheduleReconnect(companyId: string, baseDelayMs: number) {
    // Evita vários timeouts simultâneos por empresa.
    if (this.reconnectTimers.get(companyId)) return;
    const prev = this.reconnectAttempts.get(companyId) || 0;
    const nextAttempt = Math.min(prev + 1, 10);
    this.reconnectAttempts.set(companyId, nextAttempt);

    const jitter = Math.round(Math.random() * 600);
    const delay = Math.min(60_000, Math.max(1000, Math.round(baseDelayMs * Math.pow(1.6, nextAttempt - 1))) + jitter);

    const timer = setTimeout(() => {
      this.reconnectTimers.delete(companyId);
      void this.connect(companyId);
    }, delay);
    this.reconnectTimers.set(companyId, timer);

    appLogger.warn('[WhatsAppManager] scheduled reconnect', { companyId, attempt: nextAttempt, delayMs: delay });
  }

  private async waitForSocketReady(companyId: string, timeoutMsRaw?: number) {
    const timeoutMs = Math.max(0, Math.min(30_000, Math.round(Number(timeoutMsRaw ?? 6_000) || 6_000)));
    const startedAt = Date.now();
    const stepMs = 250;
    while (Date.now() - startedAt < timeoutMs) {
      const sock = this.sessions.get(companyId);
      const conn = this.connections.get(companyId);
      if (conn === 'open' && isSocketReady(sock)) return true;
      await sleep(stepMs);
    }
    return false;
  }

  private clearPendingUndecryptedFallback(companyId: string, remoteJid: string, messageId: string) {
    const key = `${companyId}:${remoteJid}:${messageId}`;
    const pending = this.pendingUndecryptedInboundFallback.get(key);
    if (pending) {
      try {
        clearTimeout(pending.timer);
      } catch {
        // ignore
      }
      this.pendingUndecryptedInboundFallback.delete(key);
    }
  }

  private scheduleUndecryptedFallback(opts: {
    companyId: string;
    remoteJid: string;
    messageId: string;
    phone?: string | null;
    isGroupChat: boolean;
  }) {
    const companyId = String(opts.companyId || '').trim();
    const remoteJid = String(opts.remoteJid || '').trim();
    const messageId = String(opts.messageId || '').trim();
    if (!companyId || !remoteJid || !messageId) return;

    const key = `${companyId}:${remoteJid}:${messageId}`;
    if (this.pendingUndecryptedInboundFallback.has(key)) return;

    const delayRaw = String(process.env.WHATSAPP_UNDECRYPTED_FALLBACK_DELAY_MS || '').trim();
    const delayParsed = delayRaw ? Number(delayRaw) : 15_000;
    const delayMs = Math.max(2_000, Math.min(60_000, Number.isFinite(delayParsed) ? delayParsed : 15_000));

    const timer = setTimeout(() => {
      // If a decrypted retry arrived, it will clear this entry.
      const stillPending = this.pendingUndecryptedInboundFallback.get(key);
      if (!stillPending) return;
      this.pendingUndecryptedInboundFallback.delete(key);

      // Only send fallbacks for the global sessions where we *must* reply.
      // Sem sessões globais neste produto: não há resposta automática de fallback.
      return;

      const fallback =
        'Não consegui ler essa mensagem agora (o WhatsApp pode estar reenviando/criptografando).\n\n' +
        'Se for uma imagem/PDF, tente reenviar ou mandar o texto junto (ex.: *gastei 23,89 no iFood*).';

      // Best-effort: do not throw from timer.
      try {
        if (opts.isGroupChat) {
          void this.sendTextToJid(companyId, remoteJid, fallback);
          return;
        }
        const phone = String(opts.phone || '').trim();
        if (phone) {
          void this.sendText(companyId, phone, fallback);
          return;
        }
        void this.sendTextToJid(companyId, remoteJid, fallback);
      } catch {
        // ignore
      }
    }, delayMs);

    try {
      (timer as any)?.unref?.();
    } catch {
      // ignore
    }

    this.pendingUndecryptedInboundFallback.set(key, { at: Date.now(), timer });
  }

  private async shouldDedupInbound(companyId: string, msg: any) {
    const id = String(msg?.key?.id || '').trim();
    const remoteJid = String(msg?.key?.remoteJid || '').trim();
    if (!id) return false;
    const k = `${companyId}:${remoteJid}:${id}`;
    const now = Date.now();
    const prev = this.recentInboundMessageIds.get(k);
    // TTL curto: só pra segurar duplicatas do mesmo evento.
    const ttlMs = 60_000;
    if (prev && now - prev < ttlMs) return true;
    this.recentInboundMessageIds.set(k, now);

    // Limpeza opportunística
    if (this.recentInboundMessageIds.size > 10_000) {
      for (const [kk, at] of this.recentInboundMessageIds) {
        if (now - at > ttlMs) this.recentInboundMessageIds.delete(kk);
      }
    }

    try {
      const inserted = await prisma.$queryRaw<Array<{ id: string }>>`
        INSERT INTO whatsapp_message_dedupe (company_id, direction, provider, message_id, remote_jid, meta)
        VALUES (${companyId}, 'in', 'baileys', ${id}, ${remoteJid || null}, '{}'::jsonb)
        ON CONFLICT (company_id, direction, provider, message_id) DO NOTHING
        RETURNING id
      `;
      if (inserted.length === 0) {
        incrementMetric('whatsapp_inbound_replay_deduped', { companyId, provider: 'baileys' });
        recordWhatsAppUsage({ companyId, direction: 'inbound', provider: 'baileys', type: 'message', status: 'deduped' });
      } else {
        recordWhatsAppUsage({
          companyId,
          direction: 'inbound',
          provider: 'baileys',
          type: 'message',
          status: 'success',
          bytes: estimateWhatsAppContentBytes(msg?.message || msg),
        });
      }
      return inserted.length === 0;
    } catch (err) {
      const code = String((err as any)?.code || '');
      const metaCode = String((err as any)?.meta?.code || '');
      const message = String((err as any)?.message || '');
      if (code !== 'P2021' && metaCode !== '42P01' && !/whatsapp_message_dedupe/i.test(message)) {
        appLogger.warn('[WhatsAppManager] persistent inbound dedupe unavailable', {
          companyId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return false;
  }

  private canonicalizeInboundPhoneForDedup(phoneRaw?: string | null) {
    const digits = String(phoneRaw || '').replace(/\D+/g, '').trim();
    if (!digits) return '';

    const withoutCountry = digits.startsWith('55') ? digits.slice(2) : digits;
    if (withoutCountry.length === 11 && withoutCountry[2] === '9') {
      return `${withoutCountry.slice(0, 2)}${withoutCountry.slice(3)}`;
    }
    return withoutCountry;
  }

  private shouldDedupInboundContent(companyId: string, phone: string, text: string) {
    const normalizedText = String(text || '').trim().toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ').slice(0, 240);
    const normalizedPhone = this.canonicalizeInboundPhoneForDedup(phone);
    if (!normalizedPhone || !normalizedText) return false;

    const key = `${companyId}:${normalizedPhone}:${normalizedText}`;
    const now = Date.now();
    const ttlMs = 20_000;
    const prev = this.recentInboundFingerprints.get(key);
    if (prev && now - prev < ttlMs) return true;
    this.recentInboundFingerprints.set(key, now);

    if (this.recentInboundFingerprints.size > 10_000) {
      for (const [fingerprint, at] of this.recentInboundFingerprints) {
        if (now - at > ttlMs) this.recentInboundFingerprints.delete(fingerprint);
      }
    }

    return false;
  }

  private async loadBaileys(): Promise<any> {
    if (this.baileys) return this.baileys;
    const loader = new Function("return import('@whiskeysockets/baileys')");
    this.baileys = await (loader() as Promise<any>);
    return this.baileys;
  }

  private getSock(companyId: string) {
    const id = String(companyId || '').trim();
    if (!id) throw new Error('companyId inválido.');
    const sock = this.sessions.get(id);
    const conn = this.connections.get(id);
    if (!sock || conn !== 'open' || !isSocketReady(sock)) {
      throw new Error(`WhatsApp da empresa ${id} não está conectado.`);
    }
    return sock;
  }

  private getCompanyThrottleMap(companyId: string) {
    const id = String(companyId || '').trim();
    let m = this.lastOutboundByCompanyPhone.get(id);
    if (!m) {
      m = new Map();
      this.lastOutboundByCompanyPhone.set(id, m);
    }
    return m;
  }

  private getDebugMaps(companyId: string) {
    const id = String(companyId || '').trim();
    let order = this.outboundDebugOrderByCompany.get(id);
    if (!order) {
      order = [];
      this.outboundDebugOrderByCompany.set(id, order);
    }
    let byId = this.outboundDebugByIdByCompany.get(id);
    if (!byId) {
      byId = new Map();
      this.outboundDebugByIdByCompany.set(id, byId);
    }
    return { order, byId };
  }

  private upsertOutboundDebugEntry(
    companyId: string,
    messageId: string,
    base?: { jid?: string; to?: string; origin?: 'server' | 'unknown' }
  ) {
    const mid = String(messageId || '').trim();
    if (!mid) return null;

    const { order, byId } = this.getDebugMaps(companyId);
    let entry = byId.get(mid);
    if (!entry) {
      entry = {
        messageId: mid,
        jid: String(base?.jid || '').trim(),
        to: String(base?.to || '').trim(),
        createdAt: new Date().toISOString(),
        origin: base?.origin || 'unknown',
      };
      byId.set(mid, entry);
      order.push(mid);
    } else {
      if (base?.jid && !entry.jid) entry.jid = String(base.jid).trim();
      if (base?.to && !entry.to) entry.to = String(base.to).trim();
      if (base?.origin === 'server') entry.origin = 'server';
    }

    if (order.length > 100) {
      const drop = order.splice(0, order.length - 100);
      for (const id of drop) byId.delete(id);
    }

    return entry;
  }

  private getQrRenderThrottleMs() {
    const raw = String(process.env.WHATSAPP_QR_RENDER_THROTTLE_MS || '').trim();
    const n = raw ? Number(raw) : 6000;
    if (!Number.isFinite(n)) return 6000;
    return Math.max(1000, Math.min(60_000, Math.round(n)));
  }

  private ensureQrDataUrlRendered(companyId: string) {
    const existing = this.qrRenderInFlight.get(companyId);
    if (existing) return existing;

    const task = (async () => {
      const qr = this.qrCodes.get(companyId);
      if (!qr) return;

      const cached = this.qrDataUrlCache.get(companyId);
      const now = Date.now();
      const throttleMs = this.getQrRenderThrottleMs();
      // Se já temos um DataURL recente, não refaz.
      if (cached && now - cached.at < throttleMs) return;

      try {
        const dataUrl = await qrcode.toDataURL(qr, { margin: 1, scale: 6 });
        this.qrDataUrlCache.set(companyId, { qr, dataUrl, at: Date.now() });
      } catch (err) {
        appLogger.warn('[WhatsAppManager] qr render failed', { companyId, err: err instanceof Error ? err.message : String(err) });
      }
    })()
      .finally(() => {
        const cur = this.qrRenderInFlight.get(companyId);
        if (cur === task) this.qrRenderInFlight.delete(companyId);
      });

    this.qrRenderInFlight.set(companyId, task);
    return task;
  }

  /**
   * Obtém o status de uma empresa específica
   */
  getStatus(companyId: string): WhatsAppRuntimeStatus {
    const connection = this.connections.get(companyId);
    const qrAvailable = !!this.qrCodes.get(companyId);
    const runtimeState: WhatsAppRuntimeStatus['runtimeState'] =
      connection === 'open'
        ? 'connected'
        : this.connectingStates.get(companyId)
          ? 'connecting'
          : this.reconnectTimers.get(companyId)
            ? 'reconnecting'
            : qrAvailable
              ? 'qr_pending'
              : /logout|encerrada|auth/i.test(String(this.lastErrors.get(companyId) || ''))
                ? 'auth_failed'
                : 'disconnected';
    return {
      connected: connection === 'open',
      connection: connection,
      runtimeState,
      phone: this.phones.get(companyId),
      qrAvailable,
      lastError: this.lastErrors.get(companyId),
      memory: getMemory()
    };
  }

  /**
   * Inicializa ou reconecta a sessão de uma empresa
   */
  async connect(companyId: string): Promise<void> {
    // Cooldown when WA connection was replaced by another session.
    const suppressedUntil = this.reconnectSuppressedUntilByCompany.get(companyId);
    if (suppressedUntil && Date.now() < suppressedUntil) {
      const waitMs = Math.max(0, suppressedUntil - Date.now());
      appLogger.warn('[WhatsAppManager] connect suppressed (cooldown)', { companyId, waitMs });
      return;
    }
    if (suppressedUntil) this.reconnectSuppressedUntilByCompany.delete(companyId);

    // Se já existe socket mas não está realmente conectado, limpamos para permitir reconexão.
    // Isso evita ficar preso num estado onde `sessions.has()` bloqueia novas tentativas.
    if (this.sessions.has(companyId) && !this.connectingStates.get(companyId)) {
      const connection = this.connections.get(companyId);
      if (connection !== 'open') {
        appLogger.warn('[WhatsAppManager] stale session detected; cleaning before reconnect', { companyId, connection });
        this.cleanupSession(companyId);
      }
    }

    if (this.sessions.has(companyId) || this.connectingStates.get(companyId)) {
      appLogger.log(`[WhatsAppManager] Empresa ${companyId} já possui conexão ou está conectando.`);
      return;
    }

    this.connectingStates.set(companyId, true);
    appLogger.log(`[WhatsAppManager] Iniciando WhatsApp para Empresa: ${companyId}`);

    const Baileys = await this.loadBaileys();
    const makeWASocket = (Baileys as any).default || (Baileys as any).makeWASocket;
    const { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason } = Baileys;

    // Pasta de autenticação específica para esta empresa
    const sessionDir = path.join(this.baseAuthPath, `company-${companyId}`);

    // Garante que a pasta existe antes do Baileys tentar gravar `creds.json`.
    // Sem isso, em um ambiente novo/limpo, pode ocorrer ENOENT e derrubar o processo.
    try {
      fs.mkdirSync(sessionDir, { recursive: true });
    } catch (e) {
      appLogger.error('[WhatsAppManager] Falha ao criar pasta de sessão', { companyId, sessionDir, error: (e as any)?.message || e });
      throw e;
    }

    // Prevent two processes from connecting using the same auth state.
    if (!this.acquireSessionLock(companyId, sessionDir)) {
      this.connectingStates.set(companyId, false);
      this.lastErrors.set(companyId, 'Sessão em uso por outra instância do servidor.');
      return;
    }

    // Proteção contra corrupção: se `creds.json` estiver inválido, tenta restaurar de backup.
    const credsPath = path.join(sessionDir, 'creds.json');
    const credsBackupPath = path.join(sessionDir, 'creds.backup.json');
    const creds = safeReadJsonFile(credsPath);
    const backup = safeReadJsonFile(credsBackupPath);

    // Se ambos inválidos (muito comum quando arquivo ficou 0 bytes em restart),
    // limpa e força novo pareamento por QR.
    if (!creds && !backup) {
      const suffix = new Date().toISOString().replace(/[:.]/g, '-');
      if (fs.existsSync(credsPath)) safeRename(credsPath, path.join(sessionDir, `creds.corrupt.${suffix}.json`));
      if (fs.existsSync(credsBackupPath)) safeRename(credsBackupPath, path.join(sessionDir, `creds.backup.corrupt.${suffix}.json`));
      // Se o rename falhar (ex: arquivo 0 bytes), garante remoção.
      safeUnlink(credsPath);
      safeUnlink(credsBackupPath);
      appLogger.warn('[WhatsAppManager] creds inválidos/ausentes; iniciando sessão nova (QR necessário)', { companyId });
    } else if (!creds && backup) {
      appLogger.warn('[WhatsAppManager] creds.json inválido; restaurando backup', { companyId });
      safeCopyFile(credsBackupPath, credsPath);
    }

    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    const { version } = await fetchLatestBaileysVersion();

    try {
      const msgRetryCounterCache = this.getMsgRetryCounterCache(companyId);
      const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        syncFullHistory: false,
        // Memória: o sistema não usa histórico, status nem canais.
        shouldSyncHistoryMessage: () => false,
        shouldIgnoreJid: (jid: string) => jid === 'status@broadcast' || !!jid?.endsWith('@newsletter'),
        keepAliveIntervalMs: this.getKeepAliveIntervalMs(),
        markOnlineOnConnect: this.getMarkOnlineOnConnect(),
        // Needed so we can observe ack/receipt updates for messages we send.
        // Without this, some deployments never emit outbound updates, causing
        // flows like Dr Obras welcome to stay "unconfirmed".
        emitOwnEvents: true,
        browser: ['VIA Universal', 'Chrome', '1.0.0'],

        // Timeouts mais generosos ajudam a evitar erros transitórios de rede virarem crash.
        // Ajustável por env se necessário.
        defaultQueryTimeoutMs: Number(process.env.WHATSAPP_QUERY_TIMEOUT_MS) || 60_000,
        connectTimeoutMs: Number(process.env.WHATSAPP_CONNECT_TIMEOUT_MS) || 60_000,

        msgRetryCounterCache,

        // Necessário para suportar retry/re-send quando o cliente não consegue
        // descriptografar e mostra "Aguardando mensagem...".
        getMessage: async (key: any) => {
          try {
            const id = String(key?.id || '').trim();
            if (!id) return undefined;
            const remoteJid = String(key?.remoteJid || '').trim();

            const cache = this.getOutboundMessageCache(companyId);
            this.pruneOutboundMessageCache(companyId);

            const debugRetry = String(process.env.WHATSAPP_DEBUG_RETRY || '').trim() === '1';
            const logPii = shouldLogPii();
            const remoteJidLog = logPii ? remoteJid : maskJidForLog(remoteJid);

            if (remoteJid) {
              const hit = cache.byKey.get(`${remoteJid}:${id}`);
              if (hit?.message) {
                if (debugRetry) appLogger.info('[WhatsAppManager] getMessage:hit', { companyId, remoteJid: remoteJidLog, id, mode: 'byKey' });
                return hit.message;
              }
            }

            const hit = cache.byId.get(id);
            if (hit?.message) {
              if (debugRetry) appLogger.info('[WhatsAppManager] getMessage:hit', { companyId, remoteJid: remoteJidLog, id, mode: 'byId' });
              return hit.message;
            }

            if (debugRetry) appLogger.warn('[WhatsAppManager] getMessage:miss', { companyId, remoteJid: remoteJidLog, id });
            return undefined;
          } catch {
            return undefined;
          }
        },
      });

      this.sessions.set(companyId, sock);

      const safeListener = <TArgs extends any[]>(eventName: string, handler: (...args: TArgs) => any) => {
        return (...args: TArgs) => {
          Promise.resolve(handler(...args)).catch((err) => {
            const message = err instanceof Error ? err.message : String(err);
            this.lastErrors.set(companyId, message);
            appLogger.error('[WhatsAppManager] listener error', { companyId, eventName, message });
          });
        };
      };

      // Debug: dump raw Baileys events (helps diagnose group onboarding, @lid, etc).
      // Enable with: WHATSAPP_DEBUG_EVENT_DUMP=1 (or WHATSAPP_DEBUG_GROUP_EVENTS=1)
      // Redacts phones/JIDs unless WHATSAPP_LOG_PII=1
      try {
        const debugDump =
          String(process.env.WHATSAPP_DEBUG_EVENT_DUMP || '').trim() === '1' ||
          String(process.env.WHATSAPP_DEBUG_GROUP_EVENTS || '').trim() === '1';
        if (debugDump && typeof (sock as any)?.ev?.process === 'function') {
          const logPii = shouldLogPii();
          const safeStringify = (value: any) => {
            try {
              return JSON.stringify(
                value,
                (_key, v) => {
                  if (logPii) return v;
                  if (typeof v !== 'string') return v;

                  // Mask common identifiers
                  if (/@s\.whatsapp\.net/i.test(v) || /@g\.us/i.test(v) || /@lid/i.test(v) || /@broadcast/i.test(v)) {
                    return maskJidForLog(v);
                  }

                  // Mask long digit sequences that look like phones
                  const digits = v.replace(/\D+/g, '');
                  if (digits.length >= 10) {
                    return v.replace(/\d/g, '*');
                  }
                  return v;
                },
                2,
              );
            } catch (e) {
              return String(e instanceof Error ? e.message : e);
            }
          };

          (sock as any).ev.process(async (events: any) => {
            try {
              if (events?.['messages.upsert']) {
                appLogger.log('📩 Nova mensagem:', safeStringify(events['messages.upsert']));
              }
              if (events?.['group-participants.update']) {
                appLogger.log('👥 Evento de grupo:', safeStringify(events['group-participants.update']));
              }
              if (events?.['groups.update']) {
                appLogger.log('⚙️ Atualização de grupo:', safeStringify(events['groups.update']));
              }
              if (events?.['connection.update']) {
                appLogger.log('🔌 Conexão:', safeStringify(events['connection.update']));
              }
            } catch (e) {
              appLogger.warn('[WhatsAppManager] event dump failed', {
                companyId,
                error: e instanceof Error ? e.message : String(e),
              });
            }
          });
        }
      } catch {
        // ignore
      }

      // Salva credenciais e mantém um backup simples do `creds.json`.
      sock.ev.on(
        'creds.update',
        safeListener('creds.update', async () => {
        await saveCreds();

        // Só sobrescreve o backup se o arquivo estiver válido (evita zerar backup).
        const parsed = safeReadJsonFile(credsPath);
        if (parsed) {
          safeCopyFile(credsPath, credsBackupPath);
        }
        }),
      );

      // Track outbound acknowledgements (best-effort) per company.
      sock.ev.on('messages.update', (updates: any[]) => {
        for (const u of updates || []) {
          if (!u?.key?.fromMe) continue;
          const mid = u?.key?.id;
          if (!mid) continue;
          const remoteJid = String(u?.key?.remoteJid || '').trim();
          const entry = this.upsertOutboundDebugEntry(companyId, String(mid), {
            jid: remoteJid,
            to: normalizeJidToPhone(remoteJid),
          });
          if (!entry) continue;
          const prevStatus = entry.status;
          entry.status = u?.update?.status ?? entry.status;
          entry.updatedAt = new Date().toISOString();
          if (entry.status != null && entry.status !== prevStatus) {
            this.logOutboundAckUpdate(companyId, entry, 'messages.update');
          }
        }
      });

      sock.ev.on('message-receipt.update', (updates: any[]) => {
        for (const u of updates || []) {
          const key = u?.key;
          if (!key?.fromMe) continue;
          const mid = key?.id;
          if (!mid) continue;
          const remoteJid = String(key?.remoteJid || '').trim();
          const entry = this.upsertOutboundDebugEntry(companyId, String(mid), {
            jid: remoteJid,
            to: normalizeJidToPhone(remoteJid),
          });
          if (!entry) continue;
          entry.receipt = u;
          entry.updatedAt = new Date().toISOString();
          this.logOutboundAckUpdate(companyId, entry, 'message-receipt.update');
        }
      });

      sock.ev.on(
        'connection.update',
        safeListener('connection.update', async (update: ConnectionState) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          this.qrCodes.set(companyId, qr);
          // Não delete o cache aqui: o painel pode estar em poll e isso causa
          // regeneração de QR pesada (CPU). Renderizamos com throttle.
          void this.ensureQrDataUrlRendered(companyId);
          appLogger.log(`[WhatsAppManager] Novo QR Code gerado para Empresa: ${companyId}`);
        }

        if (connection) {
          this.connections.set(companyId, connection);
          if (connection === 'open') {
            this.connectedAtMsByCompany.set(companyId, Date.now());
            // Prevent immediate sends right after open; WA may still be finalizing handshake.
            this.sendNotBeforeByCompany.set(companyId, Date.now() + this.getPostOpenStabilizeMs());
            this.clearReconnectTimer(companyId);
            this.reconnectAttempts.delete(companyId);
            this.qrCodes.delete(companyId);
            this.qrDataUrlCache.delete(companyId);
            this.lastErrors.delete(companyId);
            const id = sock.user?.id;
            this.phones.set(companyId, id?.split(':')[0] || '');
            appLogger.log(`[WhatsAppManager] ✅ Empresa ${companyId} CONECTADA!`);

            // Marca como saudável no banco (não requer reauth).
            patchBaileysSessionHealth(companyId, {
              requiresReauth: false,
              lastConnectedAt: new Date().toISOString(),
              lastDisconnectReason: undefined,
              lastDisconnectStatusCode: undefined,
            }).catch(() => undefined);
          }
        }

        if (connection === 'close') {
          const statusCode = (lastDisconnect as any)?.error?.output?.statusCode;
          const replacedCode = (DisconnectReason as any)?.connectionReplaced;
          const isLoggedOut = statusCode === DisconnectReason.loggedOut;
          const isReplaced = statusCode === replacedCode || statusCode === 440;
          const shouldReconnect = !isLoggedOut && !isReplaced;
          
          appLogger.warn(`[WhatsAppManager] Conexão da Empresa ${companyId} fechada. Razão: ${statusCode}`);
          
          this.cleanupSession(companyId);

          if (isReplaced) {
            const cooldownMs = Math.max(10_000, Math.min(60 * 60_000, Number(process.env.WHATSAPP_RECONNECT_REPLACED_COOLDOWN_MS) || 10 * 60_000));
            this.reconnectSuppressedUntilByCompany.set(companyId, Date.now() + cooldownMs);

            const msg = 'Conexão substituída (WhatsApp conectado em outra instância/dispositivo).';
            this.lastErrors.set(companyId, msg);

            patchBaileysSessionHealth(companyId, {
              requiresReauth: false,
              lastDisconnectAt: new Date().toISOString(),
              lastDisconnectReason: 'connection_replaced',
              lastDisconnectStatusCode: typeof statusCode === 'number' ? statusCode : undefined,
            }).catch(() => undefined);

            appLogger.warn('[WhatsAppManager] connection replaced; reconnect suppressed', { companyId, statusCode, cooldownMs });
            return;
          }
          
          if (shouldReconnect) {
            // Persistir motivo para aparecer no painel (mas sem marcar requiresReauth).
            patchBaileysSessionHealth(companyId, {
              requiresReauth: false,
              lastDisconnectAt: new Date().toISOString(),
              lastDisconnectReason: 'restart_required',
              lastDisconnectStatusCode: typeof statusCode === 'number' ? statusCode : undefined,
            }).catch(() => undefined);

            this.scheduleReconnect(companyId, 5000);
          } else {
            this.lastErrors.set(companyId, 'Sessão encerrada pelo usuário (Logout).');

            // Persistir estado e notificar admin (via Cloud API global, se configurada).
            const nowIso = new Date().toISOString();
            patchBaileysSessionHealth(companyId, {
              requiresReauth: true,
              lastDisconnectAt: nowIso,
              lastDisconnectReason: 'logged_out',
              lastDisconnectStatusCode: typeof statusCode === 'number' ? statusCode : undefined,
            }).catch(() => undefined);

            notifyAdminWhatsAppLoggedOut(companyId, {
              statusCode: typeof statusCode === 'number' ? statusCode : undefined,
              reason: 'logged_out',
            }).catch(() => undefined);

            this.resetAuth(companyId);
          }
        }
        }),
      );

      sock.ev.on(
        'messages.upsert',
        safeListener('messages.upsert', async ({ messages }: any) => {
        for (const msg of messages) {
          const hasStub = msg?.messageStubType != null;
          if ((!msg.message || msg.message == null) && !hasStub) continue;
          if (msg.key.fromMe) continue;

          const remoteJid = String(msg?.key?.remoteJid || '').trim();
          // Guard: remoteJid must be present and cannot be the bare "@g.us".
          // If this ever happens, it's a partial/invalid event and should not be processed.
          if (!remoteJid || remoteJid === '@g.us') {
            const logPii = shouldLogPii();
            appLogger.warn('[WhatsAppManager] ⚠️ JID inválido; ignorando inbound', {
              companyId,
              remoteJid: logPii ? remoteJid : maskJidForLog(remoteJid),
              participant: logPii ? msg?.key?.participant : maskJidForLog(msg?.key?.participant),
              fromMe: !!msg?.key?.fromMe,
              messageId: String(msg?.key?.id || ''),
            });
            continue;
          }

          const isGroupChat = /@g\.us$/i.test(remoteJid);

          const currentSock = this.sessions.get(companyId);

          const getSenderJid = (m: any) => {
            // Baileys 7: chats com LID trazem o número (PN) em remoteJidAlt/participantAlt.
            const pnAlt = [m?.key?.participantAlt, m?.key?.remoteJidAlt].find((j) => /@s\.whatsapp\.net$/i.test(String(j || '')));
            return (
              m?.key?.participantPn ||
              pnAlt ||
              m?.key?.participant ||
              m?.participant ||
              m?.key?.senderPn ||
              m?.key?.remoteJid ||
              ((m?.key?.fromMe && ((currentSock as any)?.user?.id || (currentSock as any)?.user?.jid)) ? ((currentSock as any)?.user?.id || (currentSock as any)?.user?.jid) : '')
            );
          };

          const normalizeJidIdentity = (jid: unknown) => {
            if (!jid) return null;
            const raw = String(jid).trim();
            if (!raw) return null;
            if (raw.endsWith('@s.whatsapp.net')) return raw.replace('@s.whatsapp.net', '');
            if (raw.endsWith('@lid')) return raw; // no phone
            if (raw.endsWith('@g.us')) return raw; // group
            return raw;
          };

          const senderJid = String(getSenderJid(msg) || '').trim();
          const senderIdentity = normalizeJidIdentity(senderJid) || normalizeJidIdentity(remoteJid) || null;

          const messageId = String(msg?.key?.id || '').trim();
          const rawMessageKeys = msg?.message && typeof msg.message === 'object' ? Object.keys(msg.message) : [];
          const isUndecryptedPlaceholder = !!messageId && Array.isArray(rawMessageKeys) && rawMessageKeys.length === 0;

          // Ignore statuses/broadcasts: são eventos que parecem "mensagem" mas não são conversa direta.
          if (/@broadcast$/i.test(remoteJid)) {
            const logPii = shouldLogPii();
            appLogger.warn('[WhatsAppManager] Ignorando inbound de broadcast/status', {
              companyId,
              remoteJid: logPii ? remoteJid : maskJidForLog(remoteJid),
            });
            continue;
          }

          // Ignore mensagens antigas (history sync/replays) para evitar respostas fantasmas na reconexão.
          const connectedAt = this.connectedAtMsByCompany.get(companyId) || 0;
          const tsAny = msg?.messageTimestamp;
          const tsSec =
            typeof tsAny === 'number'
              ? tsAny
              : typeof tsAny?.toNumber === 'function'
                ? tsAny.toNumber()
                : typeof tsAny === 'bigint'
                  ? Number(tsAny)
                  : 0;
          const tsMs = tsSec ? tsSec * 1000 : 0;
          const historySkewRaw = process.env.WHATSAPP_IGNORE_HISTORY_SKEW_MS;
          const historySkewParsed = historySkewRaw != null && String(historySkewRaw).trim() !== '' ? Number(historySkewRaw) : 60_000;
          const historySkewMs = Math.max(0, Math.min(60 * 60_000, Number.isFinite(historySkewParsed) ? historySkewParsed : 60_000));
          if (connectedAt && tsMs && tsMs < connectedAt - historySkewMs) {
            const logPii = shouldLogPii();
            appLogger.warn('[WhatsAppManager] Ignorando inbound antigo (histórico)', {
              companyId,
              remoteJid: logPii ? remoteJid : maskJidForLog(remoteJid),
              messageId: String(msg?.key?.id || ''),
              tsMs,
              connectedAt,
              historySkewMs,
            });
            continue;
          }

          // In rare cases Baileys reports connection as open but the socket user isn't ready.
          // Avoid processing inbound messages in that state.
          if (!isSocketReady(currentSock)) {
            const messageId = String(msg?.key?.id || '').trim();
            const logPii = shouldLogPii();
            appLogger.warn('[WhatsAppManager] socket não pronto; inbound ignorado', {
              companyId,
              messageId,
              remoteJid: logPii ? remoteJid : maskJidForLog(remoteJid),
            });
            continue;
          }

          // IMPORTANT: do NOT dedupe undecrypted placeholders.
          // Baileys may re-emit the same messageId later after a retry succeeds.
          // If we mark this id as seen, we will drop the decrypted copy and never process media.
          if (isUndecryptedPlaceholder) {
            const logPii = shouldLogPii();
            appLogger.warn('[WhatsAppManager] inbound placeholder (provável falha de descriptografia); aguardando retry', {
              companyId,
              remoteJid: logPii ? remoteJid : maskJidForLog(remoteJid),
              messageId,
              sender: logPii ? senderJid : maskJidForLog(senderJid),
            });

            const phoneForFallback = normalizeJidToPhone(senderJid) || normalizeJidToPhone(remoteJid);
            this.scheduleUndecryptedFallback({
              companyId,
              remoteJid,
              messageId,
              phone: phoneForFallback,
              isGroupChat,
            });
            continue;
          }

          // If we got a decrypted copy of a previously-placeholder message, cancel its fallback.
          if (messageId) {
            this.clearPendingUndecryptedFallback(companyId, remoteJid, messageId);
          }

          if (await this.shouldDedupInbound(companyId, msg)) {
            continue;
          }
          
          const unwrapped = unwrapBaileysMessage(msg.message);
          const text =
            unwrapped?.conversation ||
            unwrapped?.extendedTextMessage?.text ||
            unwrapped?.imageMessage?.caption ||
            unwrapped?.videoMessage?.caption ||
            unwrapped?.documentMessage?.caption ||
            unwrapped?.buttonsResponseMessage?.selectedDisplayText ||
            unwrapped?.buttonsResponseMessage?.selectedButtonId ||
            unwrapped?.listResponseMessage?.singleSelectReply?.selectedRowId ||
            unwrapped?.listResponseMessage?.title ||
            unwrapped?.templateButtonReplyMessage?.selectedDisplayText ||
            unwrapped?.templateButtonReplyMessage?.selectedId ||
            // Alguns fluxos mais novos de botões podem vir como interactiveResponseMessage
            unwrapped?.interactiveResponseMessage?.body?.text ||
            unwrapped?.interactiveResponseMessage?.nativeFlowResponseMessage?.name ||
            unwrapped?.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
          // Sender identity: participant is the most reliable in groups.
          // Phone might be unavailable when WhatsApp emits @lid.
          const phone = normalizeJidToPhone(senderJid) || normalizeJidToPhone(remoteJid);

          if (!phone) {
            const logPii = shouldLogPii();
            {
              const isGroupOrBroadcast = isGroupChat || /@broadcast$/i.test(remoteJid);
              appLogger.warn('[WhatsAppManager] Ignorando mensagem inbound sem phone resolvido', {
                companyId,
                remoteJid: logPii ? remoteJid : maskJidForLog(remoteJid),
                participant: logPii ? msg?.key?.participant : maskJidForLog(msg?.key?.participant),
                sender: logPii ? senderJid : maskJidForLog(senderJid),
                isGroupOrBroadcast,
              });
              continue;
            }

          }

          const hasMedia = !!(unwrapped?.imageMessage || unwrapped?.documentMessage || unwrapped?.audioMessage || unwrapped?.videoMessage);

          // Mesmo sem texto extraído, entramos no fluxo para responder com fallback.
          const shouldProcess = !!String(text || '').trim() || hasMedia;

          if (shouldProcess) {
            const queueKey = isGroupChat ? `${companyId}:${remoteJid}` : `${companyId}:${phone}`;
            void this.enqueueInbound(queueKey, async () => {
              const logPii = shouldLogPii();
              const fromLog = logPii
                ? String(phone || senderIdentity || '').trim()
                : (/\d{10,}/.test(String(phone || '')) ? maskPhoneForLog(phone) : maskJidForLog(String(senderIdentity || remoteJid)));

              // Professional debug log for inbound shape.
              if (String(process.env.WHATSAPP_DEBUG_MESSAGE || '').trim() === '1') {
                appLogger.log('📩 DEBUG MESSAGE', {
                  remoteJid: msg?.key?.remoteJid,
                  participant: msg?.key?.participant,
                  fromMe: msg?.key?.fromMe,
                  pushName: msg?.pushName,
                  messageType: Object.keys(msg?.message || {}),
                });
              }

              const safeText = String(text || '').trim();
              const textLog = logPii ? (safeText || (hasMedia ? '[mídia]' : '')) : previewForLog(safeText || (hasMedia ? '[mídia]' : ''));
              appLogger.log(`[WhatsAppManager] Mensagem inbound (Empresa: ${companyId}) de ${fromLog}: ${textLog}`);

              const inboundText = safeText;
              const media = unwrapped?.audioMessage ? 'audio' as const
                : unwrapped?.imageMessage ? 'image' as const
                : unwrapped?.videoMessage ? 'video' as const
                : unwrapped?.documentMessage ? 'document' as const
                : undefined;
              if (!inboundText && !media) return;

              // Imagem: baixa para virar referência de orçamento (o dispatcher decide se guarda).
              let image: { buffer: Buffer; mime: string } | undefined;
              if (unwrapped?.imageMessage && (await getOpenQuote(companyId, phone).catch(() => null))) {
                try {
                  const B = await this.loadBaileys();
                  const buffer = await (B as any).downloadMediaMessage(msg, 'buffer', {});
                  if (Buffer.isBuffer(buffer)) image = { buffer, mime: String(unwrapped.imageMessage.mimetype || 'image/jpeg') };
                } catch (e) {
                  appLogger.warn('[WhatsAppManager] falha ao baixar imagem', { companyId, error: (e as any)?.message || e });
                }
              }

              const dispatched = await dispatchWhatsAppInboundMessage({
                companyId,
                phone,
                text: inboundText,
                media,
                image,
              });

              if (dispatched.reply) {
                await this.sendText(companyId, phone, dispatched.reply);
              }
            });
          }
        }
        }),
      );

    } catch (err: any) {
      // Se ocorrer erro depois de criar/registrar o socket, precisamos limpar; caso contrário,
      // `sessions.has(companyId)` pode impedir futuras tentativas de reconnect.
      try {
        this.cleanupSession(companyId);
      } catch {
        // ignore
      }

      appLogger.error(`[WhatsAppManager] Erro ao conectar empresa ${companyId}:`, err);
      const msg = err instanceof Error ? err.message : String(err);
      this.lastErrors.set(companyId, msg);

      // Tenta novamente (backoff) para erros transitórios de rede/WA.
      // Se a sessão exigir QR, o painel vai disparar /connect e o QR aparecerá via /qr.
      this.scheduleReconnect(companyId, 8000);
    } finally {
      // Release the lock if we didn't end up with an active session.
      // When connected, cleanupSession() will release it.
      const conn = this.connections.get(companyId);
      if (conn !== 'open') {
        this.releaseSessionLock(companyId, path.join(this.baseAuthPath, `company-${companyId}`));
      }
      this.connectingStates.set(companyId, false);
    }
  }

  /**
   * Envia texto usando a sessão da empresa
   */
  async sendText(companyId: string, phone: string, text: string): Promise<void> {
    const jid = normalizePhoneToJid(phone);
    const message = String(text || '').trim();

     // Throttle simples: evita enviar o MESMO texto 2x seguidas
     // (ex.: mensagens duplicadas recebidas via events.upsert).
     const throttleMsRaw = process.env.WHATSAPP_OUTBOUND_THROTTLE_MS;
     const throttleMs = throttleMsRaw != null ? Number(throttleMsRaw) : 1000;
     if (Number.isFinite(throttleMs) && throttleMs > 0) {
       const throttleMap = this.getCompanyThrottleMap(companyId);
       const key = String(phone || '').replace(/\D+/g, '');
       const prev = throttleMap.get(key);
       if (prev && prev.text === message && Date.now() - prev.at < throttleMs) {
         const logPii = shouldLogPii();
         appLogger.info('[WhatsAppManager] outbound:text throttled', { companyId, to: logPii ? phone : maskPhoneForLog(phone), chars: message.length });
         return;
       }
       throttleMap.set(key, { text: message, at: Date.now() });
     }

     // Dr Obras: when the assistant returns a R2 link (Link: ...), prefer sending the file.
     try {
       const auto = extractSingleR2DocLinkForAutoSend(message);
       if (auto) {
         await this.sendDocumentFromUrlToJid(companyId, jid, {
           url: auto.url,
           fileName: auto.filenameHint,
           caption: auto.caption || undefined,
         });

         const logPii = shouldLogPii();
         const toLog = logPii ? phone : maskPhoneForLog(phone);
         appLogger.log(`[WhatsAppManager] Documento enviado (Empresa: ${companyId}) para ${toLog}`);
         appLogger.info('[WhatsAppManager] outbound:document', {
           companyId,
           to: logPii ? phone : maskPhoneForLog(phone),
           jid: logPii ? jid : maskJidForLog(jid),
           url: logPii ? auto.url : '[redacted]',
           captionChars: auto.caption.length,
         });
         return;
       }
     } catch (err) {
       // Fall back to plain text if anything goes wrong.
       appLogger.warn('[WhatsAppManager] Falha ao enviar documento via link; fallback para texto', {
         companyId,
         error: err instanceof Error ? err.message : String(err || ''),
       });
     }

    const result = await this.sendMessageWithRetry(companyId, jid, { text: message });
    this.cacheOutboundMessage(companyId, result);

    const messageId = String((result as any)?.key?.id || '').trim();
    if (messageId) {
      this.upsertOutboundDebugEntry(companyId, messageId, {
        jid,
        to: String(phone || '').replace(/\D+/g, ''),
        origin: 'server',
      });
    }

    const logPii = shouldLogPii();
    const toLog = logPii ? phone : maskPhoneForLog(phone);
    appLogger.log(`[WhatsAppManager] Mensagem enviada (Empresa: ${companyId}) para ${toLog}`);
    appLogger.info('[WhatsAppManager] outbound:text', {
      companyId,
      to: logPii ? phone : maskPhoneForLog(phone),
      jid: logPii ? jid : maskJidForLog(jid),
      messageId: messageId || undefined,
      chars: message.length,
      preview: logPii ? message : previewForLog(message),
    });
  }

  /**
   * Envia texto para um JID direto (ex.: grupos @g.us).
   * Útil quando o destino NÃO é um número/contato individual.
   */
  async sendTextToJid(companyId: string, jid: string, text: string): Promise<void> {
    const toJid = String(jid || '').trim();
    if (!toJid) return;
    const message = String(text || '').trim();
    if (!message) return;

    // Throttle simples: evita enviar o MESMO texto 2x seguidas
    const throttleMsRaw = process.env.WHATSAPP_OUTBOUND_THROTTLE_MS;
    const throttleMs = throttleMsRaw != null ? Number(throttleMsRaw) : 1000;
    if (Number.isFinite(throttleMs) && throttleMs > 0) {
      const throttleMap = this.getCompanyThrottleMap(companyId);
      const key = `jid:${toJid}`;
      const prev = throttleMap.get(key);
      if (prev && prev.text === message && Date.now() - prev.at < throttleMs) {
        const logPii = shouldLogPii();
        appLogger.info('[WhatsAppManager] outbound:text throttled', { companyId, to: logPii ? toJid : maskJidForLog(toJid), chars: message.length });
        return;
      }
      throttleMap.set(key, { text: message, at: Date.now() });
    }

    // Dr Obras: auto-send R2 links as documents for group JIDs too.
    try {
      const auto = extractSingleR2DocLinkForAutoSend(message);
      if (auto) {
        await this.sendDocumentFromUrlToJid(companyId, toJid, {
          url: auto.url,
          fileName: auto.filenameHint,
          caption: auto.caption || undefined,
        });

        const logPii = shouldLogPii();
        appLogger.log(`[WhatsAppManager] Documento enviado (Empresa: ${companyId}) para ${logPii ? toJid : maskJidForLog(toJid)}`);
        appLogger.info('[WhatsAppManager] outbound:document', {
          companyId,
          to: logPii ? toJid : maskJidForLog(toJid),
          jid: logPii ? toJid : maskJidForLog(toJid),
          url: logPii ? auto.url : '[redacted]',
          captionChars: auto.caption.length,
        });
        return;
      }
    } catch (err) {
      appLogger.warn('[WhatsAppManager] Falha ao enviar documento via link; fallback para texto', {
        companyId,
        error: err instanceof Error ? err.message : String(err || ''),
      });
    }

    let result: any;
    try {
      result = await this.sendMessageWithRetry(companyId, toJid, { text: message });
    } catch (e: any) {
      const logPii = shouldLogPii();
      appLogger.warn('[WhatsAppManager] outbound:text failed', {
        companyId,
        to: logPii ? toJid : maskJidForLog(toJid),
        error: e instanceof Error ? e.message : String(e),
      });
      throw e;
    }
    this.cacheOutboundMessage(companyId, result);

    const messageId = String((result as any)?.key?.id || '').trim();
    if (messageId) {
      this.upsertOutboundDebugEntry(companyId, messageId, {
        jid: toJid,
        to: toJid,
        origin: 'server',
      });
    }

    const logPii = shouldLogPii();
    appLogger.log(`[WhatsAppManager] Mensagem enviada (Empresa: ${companyId}) para ${logPii ? toJid : maskJidForLog(toJid)}`);
    appLogger.info('[WhatsAppManager] outbound:text', {
      companyId,
      to: logPii ? toJid : maskJidForLog(toJid),
      jid: logPii ? toJid : maskJidForLog(toJid),
      messageId: messageId || undefined,
      chars: message.length,
      preview: logPii ? message : previewForLog(message),
    });
  }

  async sendMediaBatch(companyId: string, phone: string, attachments: any[], caption?: string): Promise<void> {
    const jid = normalizePhoneToJid(phone);
    const items = Array.isArray(attachments) ? attachments : [];
    if (items.length === 0) return;

    for (let i = 0; i < items.length; i++) {
      const a: any = items[i];
      const url = String(a?.url || '').trim();
      if (!url) continue;

      const mimetype = String(a?.mimetype || '').trim() || undefined;
      const filename = String(a?.originalName || a?.filename || 'arquivo').trim();
      const cap = i === 0 ? String(caption || '').trim() || undefined : undefined;

      const resp = await axios.get(url, { responseType: 'arraybuffer', timeout: 30000 });
      const buffer = Buffer.from(resp.data);

      if (mimetype?.startsWith('image/')) {
        const result = await this.sendMessageWithRetry(companyId, jid, { image: buffer, ...(cap ? { caption: cap } : {}) });
        this.cacheOutboundMessage(companyId, result);
        const messageId = String((result as any)?.key?.id || '').trim();
        if (messageId) {
          this.upsertOutboundDebugEntry(companyId, messageId, {
            jid,
            to: String(phone || '').replace(/\D+/g, ''),
            origin: 'server',
          });
        }
      } else if (mimetype?.startsWith('video/')) {
        const result = await this.sendMessageWithRetry(companyId, jid, { video: buffer, ...(cap ? { caption: cap } : {}) });
        this.cacheOutboundMessage(companyId, result);
        const messageId = String((result as any)?.key?.id || '').trim();
        if (messageId) {
          this.upsertOutboundDebugEntry(companyId, messageId, {
            jid,
            to: String(phone || '').replace(/\D+/g, ''),
            origin: 'server',
          });
        }
      } else if (mimetype?.startsWith('audio/')) {
        const result = await this.sendMessageWithRetry(companyId, jid, { audio: buffer, mimetype });
        this.cacheOutboundMessage(companyId, result);
        const messageId = String((result as any)?.key?.id || '').trim();
        if (messageId) {
          this.upsertOutboundDebugEntry(companyId, messageId, {
            jid,
            to: String(phone || '').replace(/\D+/g, ''),
            origin: 'server',
          });
        }
      } else {
        const result = await this.sendMessageWithRetry(companyId, jid, { document: buffer, mimetype, fileName: filename, ...(cap ? { caption: cap } : {}) });
        this.cacheOutboundMessage(companyId, result);
        const messageId = String((result as any)?.key?.id || '').trim();
        if (messageId) {
          this.upsertOutboundDebugEntry(companyId, messageId, {
            jid,
            to: String(phone || '').replace(/\D+/g, ''),
            origin: 'server',
          });
        }
      }
    }
  }

  private async sendDocumentFromUrlToJid(
    companyId: string,
    jid: string,
    args: { url: string; fileName?: string; caption?: string }
  ): Promise<void> {
    const url = String(args.url || '').trim();
    if (!url) throw new Error('URL vazia.');

    const maxBytesRaw = process.env.WHATSAPP_AUTO_SEND_DOCUMENT_MAX_BYTES;
    const maxBytes = maxBytesRaw != null ? Number(maxBytesRaw) : 18 * 1024 * 1024;

    let contentType: string | undefined;
    let contentLength: number | undefined;
    try {
      const head = await axios.head(url, { timeout: 15000, maxRedirects: 3, validateStatus: () => true });
      const ct = String(head.headers?.['content-type'] || '').trim();
      const cl = Number(head.headers?.['content-length'] || NaN);
      if (ct) contentType = ct;
      if (Number.isFinite(cl)) contentLength = cl;
    } catch {
      // ignore
    }

    if (Number.isFinite(maxBytes) && maxBytes > 0 && Number.isFinite(contentLength || NaN) && (contentLength as number) > maxBytes) {
      throw new Error(`Arquivo muito grande (${contentLength} bytes).`);
    }

    const resp = await axios.get(url, { responseType: 'arraybuffer', timeout: 30000 });
    const buffer = Buffer.from(resp.data);
    if (Number.isFinite(maxBytes) && maxBytes > 0 && buffer.length > maxBytes) {
      throw new Error(`Arquivo muito grande (${buffer.length} bytes).`);
    }

    const mimetype = String(resp.headers?.['content-type'] || contentType || '').trim() || undefined;
    const safeName = String(args.fileName || 'arquivo')
      .trim()
      .replace(/[^a-zA-Z0-9_.-]+/g, '_')
      .slice(0, 120);
    const caption = String(args.caption || '').trim() || undefined;

    const result = await this.sendMessageWithRetry(companyId, jid, {
      document: buffer,
      ...(mimetype ? { mimetype } : {}),
      fileName: safeName || 'arquivo',
      ...(caption ? { caption } : {}),
    });
    this.cacheOutboundMessage(companyId, result);
  }

  async sendTextDebug(
    companyId: string,
    phone: string,
    text: string,
    opts?: { bypassThrottle?: boolean }
  ): Promise<{ jid: string; messageId?: string; timestamp?: number }> {
    const jid = normalizePhoneToJid(phone);
    return this.sendTextJidDebug(companyId, jid, text, { bypassThrottle: !!opts?.bypassThrottle, alreadyThrottled: true, toPhone: phone });
  }

  async sendTextJidDebug(
    companyId: string,
    jidRaw: string,
    text: string,
    opts?: { bypassThrottle?: boolean; alreadyThrottled?: boolean; toPhone?: string }
  ): Promise<{ jid: string; messageId?: string; timestamp?: number }> {
    const jid = String(jidRaw || '').trim();
    if (!jid) throw new Error('JID inválido.');

    const message = String(text || '').trim();
    if (!message) throw new Error('Mensagem vazia.');

    const alreadyThrottled = !!opts?.alreadyThrottled;
    const bypassThrottle = !!opts?.bypassThrottle;
    if (!alreadyThrottled && !bypassThrottle) {
      const throttleMsRaw = process.env.WHATSAPP_OUTBOUND_THROTTLE_MS;
      const throttleMs = throttleMsRaw != null ? Number(throttleMsRaw) : 1000;
      if (Number.isFinite(throttleMs) && throttleMs > 0) {
        const throttleMap = this.getCompanyThrottleMap(companyId);
        const key = String(opts?.toPhone || normalizeJidToPhone(jid) || jid).replace(/\D+/g, '');
        const prev = throttleMap.get(key);
        if (prev && prev.text === message && Date.now() - prev.at < throttleMs) {
          return { jid, messageId: 'throttled', timestamp: Date.now() };
        }
        throttleMap.set(key, { text: message, at: Date.now() });
      }
    }

    const result = await this.sendMessageWithRetry(companyId, jid, { text: message });
    this.cacheOutboundMessage(companyId, result);
    const messageId = (result as any)?.key?.id;
    const timestamp = (result as any)?.messageTimestamp
      ? Number((result as any).messageTimestamp)
      : (result as any)?.messageTimestamp?.low != null
        ? Number((result as any).messageTimestamp.low)
        : undefined;

    const mid = typeof messageId === 'string' ? messageId : undefined;
    if (mid && mid !== 'throttled') {
      const { order, byId } = this.getDebugMaps(companyId);
      const existing = byId.get(mid);
      if (existing) {
        if (!existing.jid) existing.jid = jid;
        if (!existing.to) existing.to = String(opts?.toPhone || normalizeJidToPhone(jid)).trim();
        if (!existing.createdAt) existing.createdAt = new Date().toISOString();
        existing.origin = 'server';
      } else {
        const entry = {
          messageId: mid,
          jid,
          to: String(opts?.toPhone || normalizeJidToPhone(jid)).trim(),
          createdAt: new Date().toISOString(),
          origin: 'server' as const,
        };
        byId.set(mid, entry);
        order.push(mid);
        if (order.length > 100) {
          const drop = order.splice(0, order.length - 100);
          for (const id of drop) byId.delete(id);
        }
      }
    }

    return { jid, messageId: mid, timestamp };
  }

  async checkNumber(companyId: string, phoneRaw: string): Promise<{ jid: string; exists: boolean | null }> {
    const sock = this.getSock(companyId);
    const jid = normalizePhoneToJid(phoneRaw);
    const fn = (sock as any)?.onWhatsApp;
    if (typeof fn !== 'function') {
      return { jid, exists: null };
    }

    try {
      let result: any;
      try {
        result = await fn([jid]);
      } catch {
        result = await fn(jid);
      }

      const item = Array.isArray(result) ? result[0] : result;
      const exists = typeof item?.exists === 'boolean' ? item.exists : null;
      const outJid = typeof item?.jid === 'string' && item.jid ? item.jid : jid;
      return { jid: outJid, exists };
    } catch {
      return { jid, exists: null };
    }
  }

  getOutboundDebugRecent(companyId: string, limit = 20) {
    const { order, byId } = this.getDebugMaps(companyId);
    const n = Math.max(1, Math.min(100, Math.round(Number(limit) || 20)));
    const ids = order.slice(-n).reverse();
    return ids.map((id) => byId.get(id)).filter(Boolean);
  }

  getOutboundDebugById(companyId: string, messageId: string) {
    const id = String(messageId || '').trim();
    if (!id) return null;
    const { byId } = this.getDebugMaps(companyId);
    return byId.get(id) || null;
  }

  private logOutboundAckUpdate(
    companyId: string,
    entry: { messageId: string; jid: string; to: string; updatedAt?: string; status?: any; receipt?: any; lastAckLogKey?: string; origin?: 'server' | 'unknown' },
    source: 'messages.update' | 'message-receipt.update'
  ) {
    const allowUnknown = String(process.env.WHATSAPP_LOG_ACK_UNKNOWN || '').trim() === '1';
    if (!allowUnknown && entry.origin !== 'server') return;

    const logKey = JSON.stringify({
      source,
      status: entry.status ?? null,
      receipt: !!entry.receipt,
      updatedAt: entry.updatedAt ?? null,
    });
    if (entry.lastAckLogKey === logKey) return;
    entry.lastAckLogKey = logKey;

    const logPii = shouldLogPii();
    appLogger.info('[WhatsAppManager] outbound:ack', {
      companyId,
      source,
      to: entry.to ? maskPhoneForLog(entry.to) : '',
      jid: logPii ? entry.jid : maskJidForLog(entry.jid),
      messageId: entry.messageId,
      status: entry.status ?? null,
      hasReceipt: !!entry.receipt,
      updatedAt: entry.updatedAt ?? null,
      origin: entry.origin || 'unknown',
    });
  }

  async waitForOutboundUpdate(companyId: string, messageId: string, opts?: { timeoutMs?: number; pollMs?: number }) {
    const id = String(messageId || '').trim();
    if (!id) return null;
    const timeoutMs = Math.max(200, Math.min(60_000, Math.round(Number(opts?.timeoutMs ?? 8000) || 8000)));
    const pollMs = Math.max(50, Math.min(2000, Math.round(Number(opts?.pollMs ?? 250) || 250)));

    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const entry = this.getOutboundDebugById(companyId, id);
      if (!entry) return null;
      if (entry.updatedAt || entry.status != null || entry.receipt != null) return entry;
      await new Promise((r) => setTimeout(r, pollMs));
    }
    return this.getOutboundDebugById(companyId, id);
  }

  /**
   * Gera o QR Code em Base64 para exibir no frontend
   */
  async getQrDataUrl(companyId: string): Promise<string | null> {
    const qr = this.qrCodes.get(companyId);
    if (!qr) return null;

    const cached = this.qrDataUrlCache.get(companyId);
    if (cached?.dataUrl) {
      return cached.dataUrl;
    }

    // Primeira vez: dispara render assíncrono, mas evita bloquear a request.
    void this.ensureQrDataUrlRendered(companyId);
    return null;
  }

  /**
   * Finaliza uma sessão específica
   */
  async disconnect(companyId: string, opts?: { resetAuth?: boolean }): Promise<void> {
    this.cleanupSession(companyId);
    if (opts?.resetAuth) {
      this.resetAuth(companyId);
    }
  }

  /**
   * Finaliza todas as sessões (útil em shutdown gracioso)
   */
  async disconnectAll(): Promise<void> {
    const ids = Array.from(this.sessions.keys());
    for (const companyId of ids) {
      try {
        this.cleanupSession(companyId);
      } catch {
        // ignore
      }
    }

    for (const companyId of Array.from(this.reconnectTimers.keys())) {
      this.clearReconnectTimer(companyId);
    }
    this.reconnectAttempts.clear();
  }

  /**
   * Deleta os arquivos de autenticação (para nova conexão)
   */
  resetAuth(companyId: string): void {
    const sessionDir = path.join(this.baseAuthPath, `company-${companyId}`);
    if (fs.existsSync(sessionDir)) {
      fs.rmSync(sessionDir, { recursive: true, force: true });
      appLogger.log(`[WhatsAppManager] Autenticação da Empresa ${companyId} resetada.`);
    }
    this.qrCodes.delete(companyId);
    this.qrDataUrlCache.delete(companyId);
    this.qrRenderInFlight.delete(companyId);
    this.phones.delete(companyId);
    this.lastErrors.delete(companyId);
    this.connectedAtMsByCompany.delete(companyId);
    this.reconnectSuppressedUntilByCompany.delete(companyId);
    this.sendNotBeforeByCompany.delete(companyId);
    this.connections.delete(companyId);
    this.connectingStates.set(companyId, false);
  }

  private cleanupSession(companyId: string) {
    this.clearReconnectTimer(companyId);
    this.releaseSessionLock(companyId, path.join(this.baseAuthPath, `company-${companyId}`));
    const sock = this.sessions.get(companyId);
    if (sock) {
      try { sock.ev.removeAllListeners('connection.update'); } catch {}
      try { sock.ev.removeAllListeners('creds.update'); } catch {}
      try { sock.ev.removeAllListeners('messages.upsert'); } catch {}
      try { sock.ev.removeAllListeners('messages.update'); } catch {}
      try { sock.ev.removeAllListeners('message-receipt.update'); } catch {}
      try { sock.end(); } catch {}
    }
    this.sessions.delete(companyId);
    this.connections.delete(companyId);
    this.connectedAtMsByCompany.delete(companyId);
    this.qrCodes.delete(companyId);
    this.qrDataUrlCache.delete(companyId);
    this.qrRenderInFlight.delete(companyId);
    this.phones.delete(companyId);
    this.connectingStates.set(companyId, false);

    this.reconnectAttempts.delete(companyId);
    this.reconnectSuppressedUntilByCompany.delete(companyId);
    this.sendNotBeforeByCompany.delete(companyId);

    // Limpa filas/dedup desta empresa
    for (const key of Array.from(this.inboundQueues.keys())) {
      if (key.startsWith(`${companyId}:`)) this.inboundQueues.delete(key);
    }
    for (const key of Array.from(this.recentInboundMessageIds.keys())) {
      if (key.startsWith(`${companyId}:`)) this.recentInboundMessageIds.delete(key);
    }
    for (const key of Array.from(this.recentInboundFingerprints.keys())) {
      if (key.startsWith(`${companyId}:`)) this.recentInboundFingerprints.delete(key);
    }
  }
}

// Exporta a instância única que gerencia todas as empresas
export const whatsappManager = new WhatsAppManager();
