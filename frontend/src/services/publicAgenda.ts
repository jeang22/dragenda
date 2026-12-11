import axios from 'axios';
import { getApiBaseUrl } from '@/utils/api';
import { PublicAgendaCachedEnvelope, PublicAgendaProfessional, PublicAgendaService, PublicAgendaUiConfig, PublicAgendaWorkingHoursDay } from './publicAgenda.types';
import { cacheKey } from './publicAgenda.cacheKey';
import { TTL_1_DAY, TTL_7_DAYS, normalizeEndpoint, nowMs, publicAgendaInFlight, publicAgendaMemoryCache, safeReadLocalStorage, safeWriteLocalStorage } from './publicAgenda.shared';
export type { PublicAgendaUiConfig, PublicAgendaService, PublicAgendaWorkingHoursDay, PublicAgendaProfessional, PublicAgendaCustomer, PublicAgendaCustomerProfile, PublicAgendaBusyInterval, PublicAgendaWaitlistEntry, PublicAgendaBooking, PublicAgendaBookingPayment, PublicAgendaSubscriptionClub } from './publicAgenda.types';
export { createPublicAgendaBooking, createPublicAgendaBookingsBatch, getPublicAgendaBookingPaymentStatus, getPublicAgendaBusy, getPublicAgendaCustomerProfiles, createPublicAgendaCustomerProfile, registerPublicAgendaCustomer, loginPublicAgendaCustomer, getPublicAgendaCustomerMe, createPublicAgendaWaitlistEntry, getPublicAgendaWaitlistMe, cancelPublicAgendaWaitlistEntry, getPublicAgendaBookingsMe, createPublicQuoteRequest } from './publicAgenda.shared';
export { cancelPublicAgendaBooking, reschedulePublicAgendaBooking, getPublicAgendaClub, getPublicAgendaClubMe, subscribePublicAgendaClub, unsubscribePublicAgendaClub } from './publicAgenda.reschedulePublicAgendaBooking';

// Dentro desta janela a mesma página reaproveita a resposta (o site pede /ui duas vezes ao abrir).
// Recarregar depois dela busca de novo, então o que o dono muda no painel aparece no refresh.
const PAGE_LOAD_DEDUPE_MS = 15_000;

type PublicAgendaUiResponse = { success: boolean; companyId: string; ui: PublicAgendaUiConfig; profile?: string; serviceMode?: 'appointments' | 'walkin'; updatedAt?: string | null };

// O servidor embute a resposta de /ui no HTML do site (backend/src/modules/public-site): a página nasce com a cor do estúdio.
(function seedUiFromHtml() {
  const seeded = (globalThis as any).__PUBLIC_AGENDA_UI__ as PublicAgendaUiResponse | undefined;
  const cid = String(seeded?.companyId || '').trim();
  if (!cid || !seeded?.ui) return;
  const key = cacheKey(cid, 'ui');
  const envelope: PublicAgendaCachedEnvelope<PublicAgendaUiResponse> = { etag: null, storedAt: nowMs(), data: seeded };
  publicAgendaMemoryCache.set(key, envelope);
  safeWriteLocalStorage(key, JSON.stringify(envelope));
})();

/** Resposta de /ui já conhecida (embutida no HTML ou de uma visita anterior), sem esperar a rede. */
export function peekPublicAgendaUi(companyId: string): PublicAgendaUiResponse | null {
  const key = cacheKey(String(companyId || '').trim(), 'ui');
  const mem = publicAgendaMemoryCache.get(key);
  if (mem?.data?.ui) return mem.data as PublicAgendaUiResponse;
  try {
    const parsed = JSON.parse(safeReadLocalStorage(key) || 'null') as PublicAgendaCachedEnvelope<PublicAgendaUiResponse> | null;
    if (parsed?.data?.ui && typeof parsed.storedAt === 'number') {
      publicAgendaMemoryCache.set(key, parsed);
      return parsed.data;
    }
  } catch {
    // cache corrompido
  }
  return null;
}

async function cachedPublicAgendaGet<T>(params: {
  companyId: string;
  resource: string;
  endpoint: string;
  freshTtlMs: number;
  persist?: boolean;
}): Promise<T> {
  const companyId = String(params.companyId || '').trim();
  const resource = String(params.resource || '').trim();
  if (!companyId) throw new Error('companyId inválido');
  if (!resource) throw new Error('resource inválido');

  const key = cacheKey(companyId, resource);
  const persist = params.persist !== false;
  const endpoint = normalizeEndpoint(params.endpoint);

  const mem = publicAgendaMemoryCache.get(key);
  if (mem && nowMs() - mem.storedAt < params.freshTtlMs) {
    return mem.data as T;
  }

  if (!mem && persist) {
    const raw = safeReadLocalStorage(key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as PublicAgendaCachedEnvelope<T>;
        if (parsed && typeof parsed === 'object' && 'data' in parsed && typeof (parsed as any).storedAt === 'number') {
          publicAgendaMemoryCache.set(key, parsed as any);
        }
      } catch {
        // ignore corrupted cache
      }
    }
  }

  // Re-check after potential localStorage load
  const cached = publicAgendaMemoryCache.get(key) as PublicAgendaCachedEnvelope<T> | undefined;
  if (cached && nowMs() - cached.storedAt < params.freshTtlMs) {
    return cached.data;
  }

  const inFlight = publicAgendaInFlight.get(key);
  if (inFlight) return (await inFlight) as T;

  const doRequest = (async () => {
    const baseUrl = getApiBaseUrl();
    const url = `${baseUrl}${endpoint}`;

    const headers: Record<string, string> = {};
    const prevEtag = cached?.etag ? String(cached.etag).trim() : '';
    if (prevEtag) headers['If-None-Match'] = prevEtag;

    try {
      const response = await axios({
        url,
        method: 'GET',
        headers,
        timeout: 15000,
        validateStatus: (status) => (status >= 200 && status < 300) || status === 304,
      });

      // 304: keep cached payload
      if (response.status === 304) {
        if (cached) {
          const updated: PublicAgendaCachedEnvelope<T> = {
            etag: cached.etag,
            data: cached.data,
            storedAt: nowMs(),
          };
          publicAgendaMemoryCache.set(key, updated as any);
          if (persist) safeWriteLocalStorage(key, JSON.stringify(updated));
          return cached.data;
        }

        // Defensive: 304 without a cached payload shouldn't happen.
        const retryResponse = await axios({
          url,
          method: 'GET',
          timeout: 15000,
          validateStatus: (status) => status >= 200 && status < 300,
        });
        const newEtag = String((retryResponse.headers as any)?.etag || '').trim() || null;
        const updated: PublicAgendaCachedEnvelope<T> = {
          etag: newEtag,
          data: retryResponse.data as T,
          storedAt: nowMs(),
        };
        publicAgendaMemoryCache.set(key, updated as any);
        if (persist) safeWriteLocalStorage(key, JSON.stringify(updated));
        return updated.data;
      }

      const newEtag = String((response.headers as any)?.etag || '').trim() || null;
      const updated: PublicAgendaCachedEnvelope<T> = {
        etag: newEtag,
        data: response.data as T,
        storedAt: nowMs(),
      };
      publicAgendaMemoryCache.set(key, updated as any);
      if (persist) safeWriteLocalStorage(key, JSON.stringify(updated));
      return updated.data;
    } catch (err) {
      // Offline / flaky network: fall back to cached payload if we have it.
      if (cached) return cached.data;
      throw err;
    } finally {
      publicAgendaInFlight.delete(key);
    }
  })();

  publicAgendaInFlight.set(key, doRequest);
  return (await doRequest) as T;
}

export async function getPublicAgendaPaymentPublicKey(companyId: string) {
  const cid = String(companyId || '').trim();
  return cachedPublicAgendaGet<{ success: boolean; publicKey?: string }>({
    companyId: cid,
    resource: 'payment-public-key',
    endpoint: `/public/agenda/${encodeURIComponent(cid)}/payment-public-key`,
    // Public key changes rarely; keep it fresh longer.
    freshTtlMs: TTL_7_DAYS,
  });
}

export async function getPublicAgendaUi(companyId: string) {
  const cid = String(companyId || '').trim();
  return cachedPublicAgendaGet<PublicAgendaUiResponse>({
    companyId: cid,
    resource: 'ui',
    endpoint: `/public/agenda/${encodeURIComponent(cid)}/ui`,
    // Editada no painel: passada a janela de dedupe, revalida com ETag (mudanças aparecem no refresh).
    // O payload local fica como fallback offline.
    freshTtlMs: PAGE_LOAD_DEDUPE_MS,
  });
}

export async function getPublicAgendaServices(companyId: string) {
  const cid = String(companyId || '').trim();
  return cachedPublicAgendaGet<{ success: boolean; companyId: string; services: PublicAgendaService[]; priceMode?: 'fixo' | 'orcamento' | 'misto'; updatedAt?: string | null }>({
    companyId: cid,
    resource: 'services',
    endpoint: `/public/agenda/${encodeURIComponent(cid)}/services`,
    // Services only change when company edits them.
    // Revalidate at most once/day (ETag will update immediately when DB changes).
    freshTtlMs: PAGE_LOAD_DEDUPE_MS,
  });
}

export async function getPublicAgendaProfessionals(companyId: string) {
  const cid = String(companyId || '').trim();
  return cachedPublicAgendaGet<{ success: boolean; companyId: string; professionals: PublicAgendaProfessional[]; updatedAt?: string | null }>({
    companyId: cid,
    resource: 'professionals',
    endpoint: `/public/agenda/${encodeURIComponent(cid)}/professionals`,
    // Professionals only change when company manages staff.
    // Revalidate at most once/day (ETag will update immediately when DB changes).
    freshTtlMs: PAGE_LOAD_DEDUPE_MS,
  });
}

export async function getPublicAgendaHours(companyId: string) {
  const cid = String(companyId || '').trim();
  return cachedPublicAgendaGet<{ success: boolean; companyId: string; workingHours: PublicAgendaWorkingHoursDay[]; updatedAt?: string | null }>({
    companyId: cid,
    resource: 'hours',
    endpoint: `/public/agenda/${encodeURIComponent(cid)}/hours`,
    // Company working hours configuration is usually stable.
    // Revalidate at most once/day (ETag will update immediately when DB changes).
    freshTtlMs: PAGE_LOAD_DEDUPE_MS,
  });
}
