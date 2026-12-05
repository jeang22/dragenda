import { useEffect, useMemo, useRef, useState } from 'react';

import { fetchBootstrap } from '@/totem/public/api';
import {
  buildTotemCacheKey,
  markChecked,
  needsUpdate,
  persistBootstrap,
  prefetchBootstrapMedia,
  readBootstrapFast,
  readBootstrapFromIdb,
  type TotemBootstrapResponse,
} from '@/totem/offline/bootstrap';
import { offlineLog } from '@/totem/offline/offlineLog';
import { getSession } from '@/totem/public/deviceStorage';
import { prefetchPublicSegmentResources } from '@/totem/offline/segmentPrefetch';
import { preloadTotemRuntimeAssets } from '@/totem/offline/runtimeAssetPreload';
import { TotemRuntimeContextValue, TotemRuntimeProviderProps } from './TotemRuntimeContext.types';
import { TotemRuntimeContext } from './TotemRuntimeContext.totemRuntimeStaticProvider';
import { logTotemRuntime, stablePayloadString } from './TotemRuntimeContext.shared';
export { TotemRuntimeStaticProvider, useTotemRuntime } from './TotemRuntimeContext.totemRuntimeStaticProvider';

export function TotemRuntimeProvider({
  children,
  companyId,
  totemSlug,
  authHeaders,
  useSecureSlugEndpoint,
  refreshIntervalMs,
}: TotemRuntimeProviderProps) {
  const normalizedCompanyId = String(companyId || '').trim();
  const normalizedSlug = String(totemSlug || '').trim();
  const cacheKey = buildTotemCacheKey({ companyId: normalizedCompanyId, slug: normalizedSlug });

  const initial = (() => {
    const fast = readBootstrapFast(cacheKey);
    if (!fast?.payload) {
      offlineLog('warn', 'runtime.bootstrap.fast.miss', { cacheKey, slug: normalizedSlug, companyId: normalizedCompanyId });
      return {
        hasData: false,
        pages: [] as any[],
        config: null as any,
        queueConfig: null as any,
        services: [] as any[],
        ticketTypes: [] as any[],
        rooms: [] as any[],
        groups: [] as any[],
        configVersion: '',
        mediaVersion: '',
        queueVersion: '',
        bootstrapVersion: '',
      };
    }
    offlineLog('info', 'runtime.bootstrap.fast.hit', {
      cacheKey,
      slug: normalizedSlug,
      companyId: normalizedCompanyId,
      pagesLen: Array.isArray(fast.payload?.pages) ? fast.payload.pages.length : 0,
      hasConfig: Boolean(fast.payload?.config),
    });
    return {
      hasData: true,
      pages: Array.isArray(fast.payload?.pages) ? fast.payload.pages : [],
      config: fast.payload?.config ?? null,
      queueConfig: fast.payload?.queueConfig ?? null,
      services: Array.isArray(fast.payload?.services) ? fast.payload.services : [],
      ticketTypes: Array.isArray(fast.payload?.ticketTypes) ? fast.payload.ticketTypes : [],
      rooms: Array.isArray(fast.payload?.rooms) ? fast.payload.rooms : [],
      groups: Array.isArray(fast.payload?.groups) ? fast.payload.groups : [],
      configVersion: String(fast.configVersion || ''),
      mediaVersion: String(fast.mediaVersion || ''),
      queueVersion: String((fast as any).queueVersion || ''),
      bootstrapVersion: String((fast as any).bootstrapVersion || ''),
    };
  })();

  const [loading, setLoading] = useState(!initial.hasData);
  const [error, setError] = useState<string | null>(null);
  const [pages, setPages] = useState<any[]>(initial.pages);
  const [totemConfig, setTotemConfig] = useState<any>(initial.config);
  const [queueConfig, setQueueConfig] = useState<any>(initial.queueConfig);
  const [services, setServices] = useState<any[]>(initial.services);
  const [ticketTypes, setTicketTypes] = useState<any[]>(initial.ticketTypes);
  const [rooms, setRooms] = useState<any[]>(initial.rooms);
  const [groups, setGroups] = useState<any[]>(initial.groups);

  const didPrefetchOnceRef = useRef(false);
  const didPrefetchSegmentOnceRef = useRef(false);
  const syncInFlightRef = useRef(false);
  const versionRef = useRef({
    configVersion: initial.hasData ? initial.configVersion : '',
    mediaVersion: initial.hasData ? initial.mediaVersion : '',
    queueVersion: initial.hasData ? initial.queueVersion : '',
    bootstrapVersion: initial.hasData ? initial.bootstrapVersion : '',
  });

  const pagesRef = useRef<any[]>([]);
  const configRef = useRef<any>(null);
  pagesRef.current = pages;
  configRef.current = totemConfig;

  const applyRuntimePayload = useMemo(() => {
    return (params: {
      source: string;
      configVersion?: string;
      mediaVersion?: string;
      payload?: any;
      forceIfEmpty?: boolean;
      forceApply?: boolean;
    }) => {
      const payload = params.payload;
      if (!payload) return false;
      const nextConfigVersion = String(params.configVersion || '');
      const nextMediaVersion = String(params.mediaVersion || '');
      const hasAnythingNow = (pagesRef.current && pagesRef.current.length > 0) || configRef.current != null;
      const sameVersion =
        hasAnythingNow &&
        nextConfigVersion &&
        nextMediaVersion &&
        versionRef.current.configVersion === nextConfigVersion &&
        versionRef.current.mediaVersion === nextMediaVersion;

      if (sameVersion && !params.forceIfEmpty && !params.forceApply) {
        setLoading(false);
        setError(null);
        offlineLog('info', 'runtime.apply.skipped_same_version', {
          cacheKey,
          source: params.source,
          configVersion: nextConfigVersion,
          mediaVersion: nextMediaVersion,
        });
        return false;
      }

      const nextPages = Array.isArray(payload?.pages) ? payload.pages : [];
      const nextConfig = payload?.config ?? null;
      const nextQueueConfig = payload?.queueConfig ?? null;
      const nextServices = Array.isArray(payload?.services) ? payload.services : [];
      const nextTicketTypes = Array.isArray(payload?.ticketTypes) ? payload.ticketTypes : [];
      const nextRooms = Array.isArray(payload?.rooms) ? payload.rooms : [];
      const nextGroups = Array.isArray(payload?.groups) ? payload.groups : [];
      logTotemRuntime('TOTEM_RUNTIME_APPLY_START', {
        cacheKey,
        source: params.source,
        configVersion: nextConfigVersion,
        mediaVersion: nextMediaVersion,
      });
      versionRef.current = {
        ...versionRef.current,
        configVersion: nextConfigVersion || versionRef.current.configVersion,
        mediaVersion: nextMediaVersion || versionRef.current.mediaVersion,
      };
      setPages(nextPages);
      setTotemConfig(nextConfig);
      setQueueConfig(nextQueueConfig);
      setServices(nextServices);
      setTicketTypes(nextTicketTypes);
      setRooms(nextRooms);
      setGroups(nextGroups);
      setLoading(false);
      setError(null);
      if (params.source.startsWith('network')) {
        logTotemRuntime('TOTEM_RUNTIME_REFRESHED', {
          cacheKey,
          source: params.source,
          configVersion: versionRef.current.configVersion,
          mediaVersion: versionRef.current.mediaVersion,
          pagesLen: nextPages.length,
          servicesLen: nextServices.length,
          ticketTypesLen: nextTicketTypes.length,
        });
        logTotemRuntime('TOTEM_MEDIA_PLAYLIST_UPDATED', {
          cacheKey,
          source: params.source,
          mediaVersion: versionRef.current.mediaVersion,
          pagesLen: nextPages.length,
        });
        logTotemRuntime('TOTEM_QUEUE_OPTIONS_UPDATED', {
          cacheKey,
          source: params.source,
          queueVersion: versionRef.current.queueVersion,
          servicesLen: nextServices.length,
          ticketTypesLen: nextTicketTypes.length,
          roomsLen: nextRooms.length,
          groupsLen: nextGroups.length,
        });
      }
      logTotemRuntime('TOTEM_RUNTIME_APPLY_DONE', {
        cacheKey,
        source: params.source,
        configVersion: versionRef.current.configVersion,
        mediaVersion: versionRef.current.mediaVersion,
        queueVersion: versionRef.current.queueVersion,
        bootstrapVersion: versionRef.current.bootstrapVersion,
      });
      offlineLog('info', 'runtime.apply.updated', {
        cacheKey,
        source: params.source,
        pagesLen: nextPages.length,
        hasConfig: Boolean(nextConfig),
        configVersion: versionRef.current.configVersion,
        mediaVersion: versionRef.current.mediaVersion,
      });
      return true;
    };
  }, [cacheKey]);

  const requestHeaders = useMemo(() => {
    const base: Record<string, string> = {};
    if (authHeaders) {
      for (const [k, v] of Object.entries(authHeaders)) {
        if (v != null) base[k] = String(v);
      }
    }
    return base;
  }, [authHeaders]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const fromDb = await readBootstrapFromIdb(cacheKey);
        if (cancelled) return;
        if (fromDb?.payload) {
          if (String((fromDb as any)?.queueVersion || '') || String((fromDb as any)?.bootstrapVersion || '')) {
            versionRef.current = {
              ...versionRef.current,
              queueVersion: String((fromDb as any)?.queueVersion || versionRef.current.queueVersion || ''),
              bootstrapVersion: String((fromDb as any)?.bootstrapVersion || versionRef.current.bootstrapVersion || ''),
            };
          }
          offlineLog('info', 'runtime.bootstrap.idb.hit', {
            cacheKey,
            pagesLen: Array.isArray(fromDb.payload?.pages) ? fromDb.payload.pages.length : 0,
            hasConfig: Boolean(fromDb.payload?.config),
            configVersion: String(fromDb.configVersion || ''),
            mediaVersion: String(fromDb.mediaVersion || ''),
          });
          applyRuntimePayload({
            source: 'idb',
            configVersion: fromDb.configVersion,
            mediaVersion: fromDb.mediaVersion,
            payload: fromDb.payload,
            forceIfEmpty: !initial.hasData,
          });
        } else {
          offlineLog('warn', 'runtime.bootstrap.idb.miss', { cacheKey });
        }
      } catch (e: any) {
        offlineLog('warn', 'runtime.bootstrap.idb.fail', { cacheKey, message: e?.message || String(e) });
      }
    })();

    async function syncOnce() {
      if (!normalizedSlug) return;
      if (syncInFlightRef.current) {
        logTotemRuntime('TOTEM_SYNC_SKIPPED_IN_FLIGHT', { cacheKey });
        return;
      }
      syncInFlightRef.current = true;

      offlineLog('info', 'runtime.sync.start', { cacheKey, slug: normalizedSlug, companyId: normalizedCompanyId });
      logTotemRuntime('TOTEM_VERSION_CHECK_START', {
        cacheKey,
        slug: normalizedSlug,
        companyId: normalizedCompanyId,
      });
      logTotemRuntime('TOTEM_LOCAL_VERSIONS', {
        cacheKey,
        configVersion: versionRef.current.configVersion,
        mediaVersion: versionRef.current.mediaVersion,
        queueVersion: versionRef.current.queueVersion,
        bootstrapVersion: versionRef.current.bootstrapVersion,
      });

      try {
        const apiRes = await fetchBootstrap({
          slug: normalizedSlug,
          companyId: normalizedCompanyId,
          useSecureSlugEndpoint,
          configVersion: versionRef.current.configVersion,
          mediaVersion: versionRef.current.mediaVersion,
          queueVersion: versionRef.current.queueVersion,
          bootstrapVersion: versionRef.current.bootstrapVersion,
        });

        logTotemRuntime('TOTEM_SYNC_HTTP_STATUS', {
          cacheKey,
          status: Number((apiRes as any)?.httpStatus || (apiRes?.notModified ? 304 : 200)),
          notModified: Boolean(apiRes?.notModified),
        });

        if (apiRes?.notModified) {
          const nextVersions = {
            configVersion: String(apiRes.configVersion || versionRef.current.configVersion || ''),
            mediaVersion: String(apiRes.mediaVersion || versionRef.current.mediaVersion || ''),
            queueVersion: String((apiRes as any)?.queueVersion || versionRef.current.queueVersion || ''),
            bootstrapVersion: String((apiRes as any)?.bootstrapVersion || versionRef.current.bootstrapVersion || ''),
          };
          versionRef.current = nextVersions;
          await markChecked(cacheKey, nextVersions);
          setLoading(false);
          setError(null);
          offlineLog('info', 'runtime.sync.not_modified', {
            cacheKey,
            configVersion: nextVersions.configVersion,
            mediaVersion: nextVersions.mediaVersion,
          });
          logTotemRuntime('TOTEM_VERSION_NOT_MODIFIED', {
            cacheKey,
            configVersion: nextVersions.configVersion,
            mediaVersion: nextVersions.mediaVersion,
            queueVersion: nextVersions.queueVersion,
            bootstrapVersion: nextVersions.bootstrapVersion,
          });
          logTotemRuntime('TOTEM_LAST_SYNC_AT', { cacheKey, status: 304, at: new Date().toISOString() });
          return;
        }

        const normalized: TotemBootstrapResponse = {
          configVersion: String(apiRes?.configVersion || ''),
          mediaVersion: String(apiRes?.mediaVersion || ''),
          payload: apiRes?.payload ?? { pages: [], config: null },
          queueVersion: String((apiRes as any)?.queueVersion || ''),
          bootstrapVersion: String((apiRes as any)?.bootstrapVersion || ''),
          mediaUrls: Array.isArray(apiRes?.mediaUrls) ? apiRes.mediaUrls : undefined,
        };
        versionRef.current.queueVersion = String((apiRes as any)?.queueVersion || versionRef.current.queueVersion || '');
        versionRef.current.bootstrapVersion = String((apiRes as any)?.bootstrapVersion || versionRef.current.bootstrapVersion || '');
        logTotemRuntime('TOTEM_SYNC_PAYLOAD_RECEIVED', {
          cacheKey,
          status: Number((apiRes as any)?.httpStatus || 200),
          configVersion: normalized.configVersion,
          mediaVersion: normalized.mediaVersion,
          queueVersion: versionRef.current.queueVersion,
          bootstrapVersion: versionRef.current.bootstrapVersion,
          pagesLen: Array.isArray(normalized.payload?.pages) ? normalized.payload.pages.length : 0,
          servicesLen: Array.isArray(normalized.payload?.services) ? normalized.payload.services.length : 0,
          ticketTypesLen: Array.isArray(normalized.payload?.ticketTypes) ? normalized.payload.ticketTypes.length : 0,
        });
        logTotemRuntime('TOTEM_SERVER_VERSIONS', {
          cacheKey,
          configVersion: normalized.configVersion,
          mediaVersion: normalized.mediaVersion,
          queueVersion: String((apiRes as any)?.queueVersion || ''),
          bootstrapVersion: String((apiRes as any)?.bootstrapVersion || ''),
        });

        void preloadTotemRuntimeAssets({
          cacheKey,
          totemConfig: normalized.payload?.config,
          pages: Array.isArray(normalized.payload?.pages) ? normalized.payload.pages : [],
          mediaUrls: normalized.mediaUrls,
        });

        const shouldUpdate = await needsUpdate(cacheKey, {
          configVersion: normalized.configVersion,
          mediaVersion: normalized.mediaVersion,
          queueVersion: normalized.queueVersion,
          bootstrapVersion: normalized.bootstrapVersion,
        });

        offlineLog('info', 'runtime.sync.fetched', {
          cacheKey,
          configVersion: normalized.configVersion,
          mediaVersion: normalized.mediaVersion,
          shouldUpdate,
        });
        if (shouldUpdate) {
          logTotemRuntime('TOTEM_VERSION_CHANGED', {
            cacheKey,
            localConfigVersion: versionRef.current.configVersion,
            localMediaVersion: versionRef.current.mediaVersion,
            serverConfigVersion: normalized.configVersion,
            serverMediaVersion: normalized.mediaVersion,
          });
        }

        const hasAnythingNow = (pagesRef.current && pagesRef.current.length > 0) || configRef.current != null;
        const payloadChangedSameVersion =
          !shouldUpdate &&
          hasAnythingNow &&
          Boolean(normalized.payload) &&
          (stablePayloadString(normalized.payload?.config) !== stablePayloadString(configRef.current) ||
            stablePayloadString(Array.isArray(normalized.payload?.pages) ? normalized.payload.pages : []) !==
              stablePayloadString(pagesRef.current || []));

        if (!didPrefetchSegmentOnceRef.current) {
          didPrefetchSegmentOnceRef.current = true;
          const session = getSession(normalizedSlug);
          const segment = String((session as any)?.segment || '').trim();
          const companyIdForSegment = String((session as any)?.companyId || normalizedCompanyId || '').trim();
          void prefetchPublicSegmentResources({
            segment,
            cacheKey,
            slug: normalizedSlug,
            companyId: companyIdForSegment,
          });
        }

        if (shouldUpdate || payloadChangedSameVersion) {
          if (cancelled) return;
          applyRuntimePayload({
            source: shouldUpdate ? 'network_update' : 'network_payload_changed_same_version',
            configVersion: normalized.configVersion,
            mediaVersion: normalized.mediaVersion,
            payload: normalized.payload,
            forceApply: shouldUpdate || payloadChangedSameVersion,
          });

          // A configuracao precisa chegar a tela antes de qualquer trabalho de
          // cache/midia. Uma imagem indisponivel nunca pode impedir a ordem ou
          // os servicos novos de entrarem em vigor.
          await persistBootstrap(cacheKey, normalized);
          logTotemRuntime('TOTEM_CACHE_REPLACED', {
            cacheKey,
            configVersion: normalized.configVersion,
            mediaVersion: normalized.mediaVersion,
          });
          didPrefetchOnceRef.current = true;
          void prefetchBootstrapMedia(cacheKey, normalized).catch((error: any) => {
            offlineLog('warn', 'runtime.prefetch.media.fail', {
              cacheKey,
              message: error?.message || String(error),
            });
          });
          void preloadTotemRuntimeAssets({
            cacheKey,
            totemConfig: normalized.payload?.config,
            pages: Array.isArray(normalized.payload?.pages) ? normalized.payload.pages : [],
            mediaUrls: normalized.mediaUrls,
          }).catch((error: any) => {
            offlineLog('warn', 'runtime.preload.assets.fail', {
              cacheKey,
              message: error?.message || String(error),
            });
          });
          logTotemRuntime('TOTEM_BOOTSTRAP_UPDATED_FROM_SERVER', {
            cacheKey,
            source: shouldUpdate ? 'network_update' : 'network_payload_changed_same_version',
            configVersion: normalized.configVersion,
            mediaVersion: normalized.mediaVersion,
          });
          logTotemRuntime('TOTEM_LAST_SYNC_AT', { cacheKey, status: 200, at: new Date().toISOString() });

          if (payloadChangedSameVersion) {
            offlineLog('warn', 'runtime.sync.payload_changed_same_version', {
              cacheKey,
              configVersion: normalized.configVersion,
              mediaVersion: normalized.mediaVersion,
            });
          }
        } else {
          if (!didPrefetchOnceRef.current) {
            didPrefetchOnceRef.current = true;
            void prefetchBootstrapMedia(cacheKey, normalized);
          }

          if (!hasAnythingNow && normalized.payload) {
            await persistBootstrap(cacheKey, normalized);
            await prefetchBootstrapMedia(cacheKey, normalized);
            didPrefetchOnceRef.current = true;

            if (cancelled) return;
            applyRuntimePayload({
              source: 'network_initial_same_version',
              configVersion: normalized.configVersion,
              mediaVersion: normalized.mediaVersion,
              payload: normalized.payload,
              forceIfEmpty: true,
            });
          }

          await markChecked(cacheKey, {
            configVersion: normalized.configVersion,
            mediaVersion: normalized.mediaVersion,
            queueVersion: normalized.queueVersion,
            bootstrapVersion: normalized.bootstrapVersion,
          });
          logTotemRuntime('TOTEM_LAST_SYNC_AT', { cacheKey, status: 200, at: new Date().toISOString() });
          offlineLog('info', 'runtime.sync.checked', { cacheKey, configVersion: normalized.configVersion, mediaVersion: normalized.mediaVersion });
        }
      } catch (e: any) {
        if (cancelled) return;
        const hasAnything = (pagesRef.current && pagesRef.current.length > 0) || configRef.current != null;
        if (!hasAnything) {
          setError(e?.message || 'Erro ao sincronizar bootstrap');
          setLoading(false);
        }

        offlineLog('warn', 'runtime.sync.fail', { cacheKey, message: e?.message || String(e) });
      } finally {
        syncInFlightRef.current = false;
      }
    }

    void syncOnce();

    const interval = Number(refreshIntervalMs) > 0 ? Number(refreshIntervalMs) : 0;
    const timer = interval > 0 ? setInterval(() => void syncOnce(), interval) : null;
    const syncOnWake = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void syncOnce();
    };
    window.addEventListener('focus', syncOnWake);
    document.addEventListener('visibilitychange', syncOnWake);
    try {
      (window as any).__totemDebugSyncNow = () => {
        logTotemRuntime('TOTEM_DEBUG_SYNC_NOW_CALLED', { cacheKey, slug: normalizedSlug, companyId: normalizedCompanyId });
        return syncOnce();
      };
    } catch {
      // ignore
    }

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      window.removeEventListener('focus', syncOnWake);
      document.removeEventListener('visibilitychange', syncOnWake);
      try {
        if ((window as any).__totemDebugSyncNow) delete (window as any).__totemDebugSyncNow;
      } catch {
        // ignore
      }
    };
  }, [applyRuntimePayload, cacheKey, normalizedCompanyId, normalizedSlug, useSecureSlugEndpoint, refreshIntervalMs]);

  useEffect(() => {
    preloadTotemRuntimeAssets({
      cacheKey,
      totemConfig,
      pages,
    });
  }, [cacheKey, pages, totemConfig]);

  const value = useMemo<TotemRuntimeContextValue>(
    () => ({
      loading,
      error,
      pages,
      totemConfig,
      queueConfig,
      services,
      ticketTypes,
      rooms,
      groups,
      companyId: normalizedCompanyId,
      totemSlug: normalizedSlug,
    }),
    [loading, error, pages, totemConfig, queueConfig, services, ticketTypes, rooms, groups, normalizedCompanyId, normalizedSlug]
  );

  return <TotemRuntimeContext.Provider value={value}>{children}</TotemRuntimeContext.Provider>;
}
