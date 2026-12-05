import { useState, useEffect, useCallback } from 'react';
import apiClient from '@/services/apiClient';
import { appLogger } from '@/utils/logger';
import { Totem, TotemConfig, UseTotemsOptions } from './useTotems.types';
import { generateAutoSlug } from './useTotems.shared';
export type { Totem, TotemConfig, TotemPage, PageConfig, FormField, PaymentType, UseTotemsOptions } from './useTotems.types';

export const useTotems = (options: UseTotemsOptions = {}) => {
  const normalizedFranchiseId = String(options.franchiseId || '').trim();
  const isFranchiseMode = Boolean(normalizedFranchiseId);
  const [totems, setTotems] = useState<Totem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usesMockData, setUsesMockData] = useState(false);
  const [hasFetchedOnce, setHasFetchedOnce] = useState(false);

  /**
   * Carrega todos os totens da empresa
   */
  const fetchTotems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (isFranchiseMode) {
        const response = await apiClient.get(`/api/franchises/${encodeURIComponent(normalizedFranchiseId)}/totem-template/totems`);
        const raw = response.data?.totems ?? [];
        const mapped: Totem[] = Array.isArray(raw)
          ? (raw as any[]).map((t) => ({
              id: String(t?.id || ''),
              slug: t?.slug ? String(t.slug) : undefined,
              name: String(t?.name || ''),
              location: String(t?.location || ''),
              status: (String(t?.status || 'offline') as Totem['status']),
              lastUpdate: new Date(t?.lastUpdate || Date.now()),
              companyId: String(t?.companyId || ''),
              deviceId: t?.deviceId ? String(t.deviceId) : undefined,
              activationCode: t?.activationCode ? String(t.activationCode) : undefined,
            }))
          : [];
        setTotems(mapped.filter((t) => t.id));
      } else {
        // Como baseURL já é http://localhost:5050/api/igreja, basta usar /totems
        const response = await apiClient.get('/api/totems');
        const raw = response.data?.data ?? response.data ?? [];
        setTotems(raw as Totem[]);
      }
      setUsesMockData(false);
    } catch (err: any) {
      appLogger.error('Erro ao carregar totens da API:', err?.response?.data || err?.message);
      setUsesMockData(false);
      setError(err?.response?.data?.message || err?.message || 'Erro ao carregar totens');
    } finally {
      setLoading(false);
      setHasFetchedOnce(true);
    }
  }, [isFranchiseMode, normalizedFranchiseId]);

  /**
   * Busca um totem específico por ID
   */
  const fetchTotem = useCallback(
    async (id: string): Promise<Totem | null> => {
      setLoading(true);
      setError(null);
      try {
        if (isFranchiseMode) {
          const response = await apiClient.get(
            `/api/franchises/${encodeURIComponent(normalizedFranchiseId)}/totem-template/totems/${encodeURIComponent(id)}`
          );
          const raw = (response.data?.totem ?? response.data?.data ?? response.data) as any;
          if (!raw?.id) return null;
          return {
            ...(raw as Totem),
            // expose franchiseId to UI (tabs) without breaking type
            ...(normalizedFranchiseId ? ({ franchiseId: normalizedFranchiseId } as any) : {}),
          };
        }

        const response = await apiClient.get(`/api/totems/${id}`);
        return (response.data?.data ?? response.data) as Totem;
      } catch (err: any) {
        appLogger.error('Erro ao buscar totem na API:', err?.response?.data || err?.message);
        setError(err?.response?.data?.message || err?.message || 'Erro ao buscar totem');
        return null;
      } finally {
        setLoading(false);
      }
    },
    [isFranchiseMode, normalizedFranchiseId]
  );

  // (fetchTotem moved above to support franchise mode)

  /**
   * Reseta o código de ativação (somente master_admin)
   */
  const resetActivationCode = useCallback(
    async (id: string): Promise<Totem | null> => {
      setLoading(true);
      setError(null);
      try {
        const response = await apiClient.post(`/api/totems/${id}/activation-code/reset`);
        const updated = (response.data?.totem ?? response.data?.data ?? response.data) as Totem;

        if (updated?.id) {
          setTotems((prev) => prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)));
        }

        setUsesMockData(false);
        return updated;
      } catch (err: any) {
        const message = err?.response?.data?.message || err?.response?.data?.error || err?.message || 'Erro ao resetar código';
        setError(message);
        throw new Error(message);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  /**
   * Desvincula o dispositivo do totem (company_admin/master_admin)
   */
  const unbindDevice = useCallback(async (id: string): Promise<Totem | null> => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiClient.post(`/api/totems/${id}/device/unbind`);
      const updated = (response.data?.totem ?? response.data?.data ?? response.data) as Totem;

      if (updated?.id) {
        setTotems((prev) => prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)));
      } else {
        setTotems((prev) => prev.map((t) => (t.id === id ? { ...t, deviceId: undefined } : t)));
      }

      setUsesMockData(false);
      return updated?.id ? updated : null;
    } catch (err: any) {
      const status = err?.response?.status;
      const backendMessage = err?.response?.data?.message || err?.response?.data?.error;

      if (status && status >= 400 && status < 500) {
        const message = backendMessage || err?.message || 'Erro ao desvincular dispositivo';
        setError(message);
        throw new Error(message);
      }

      const message = backendMessage || err?.message || 'Erro ao desvincular dispositivo';
      setError(message);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Cria um novo totem com as 8 páginas padrão
   */
  const createTotem = async (data: Partial<Totem>): Promise<Totem | null> => {
    setLoading(true);
    setError(null);
    try {
      if (isFranchiseMode) {
        const response = await apiClient.post(
          `/api/franchises/${encodeURIComponent(normalizedFranchiseId)}/totem-template/totems`,
          {
            name: data.name,
            location: data.location,
            slug: data.slug,
          }
        );
        const created = (response.data?.totem ?? response.data?.data ?? response.data) as Totem;
        if (created?.id) {
          setTotems((prev) => [...prev, created]);
        }
        setUsesMockData(false);
        return created?.id ? created : null;
      }

      // Evita gerar slug com lista vazia antes do primeiro fetch.
      if (!hasFetchedOnce) {
        try {
          await fetchTotems();
        } catch {
          // ignore
        }
      }

      // Gerar slug automático se não fornecido
      const slug = data.slug || generateAutoSlug(totems);
      
      const response = await apiClient.post('/api/totems', { ...data, slug });
      const newTotem = (response.data?.data ?? response.data) as Totem;
      
      // Backend já cria as 8 páginas padrão automaticamente
      appLogger.log(`✅ Totem criado com sucesso! As 8 páginas padrão foram criadas automaticamente.`);
      
      setTotems([...totems, newTotem]);
      setUsesMockData(false);
      return newTotem;
    } catch (err: any) {
      const status = err?.response?.status;
      const backendMessage = err?.response?.data?.message || err?.response?.data?.error;

      // Se é erro de validação/conflito/etc (4xx), não faz fallback para totem local.
      if (status && status >= 400 && status < 500) {
        const message = backendMessage || err?.message || 'Erro ao criar totem';
        setError(message);
        throw new Error(message);
      }

      const message = backendMessage || err?.message || 'Erro ao criar totem';
      setError(message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Atualiza um totem existente
   */
  const updateTotem = async (id: string, data: Partial<Totem>): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      if (isFranchiseMode) {
        await apiClient.put(
          `/api/franchises/${encodeURIComponent(normalizedFranchiseId)}/totem-template/totems/${encodeURIComponent(id)}`,
          data
        );
        setTotems((prev) => prev.map((t) => (t.id === id ? { ...t, ...data, lastUpdate: new Date() } : t)));
        setUsesMockData(false);
        return true;
      }

      const response = await apiClient.put(`/api/totems/${id}`, data);
      const updated = (response.data?.data ?? response.data) as Totem;
      setTotems(totems.map(t => t.id === id ? updated : t));
      setUsesMockData(false);
      return true;
    } catch (err: any) {
      const backendMessage = err?.response?.data?.message || err?.response?.data?.error;
      const message = backendMessage || err?.message || 'Erro ao atualizar totem';
      setError(message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Remove um totem
   */
  const deleteTotem = async (id: string): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      if (isFranchiseMode) {
        await apiClient.delete(
          `/api/franchises/${encodeURIComponent(normalizedFranchiseId)}/totem-template/totems/${encodeURIComponent(id)}`
        );
        setTotems((prev) => prev.filter((t) => t.id !== id));
        setUsesMockData(false);
        return true;
      }
      await apiClient.delete(`/api/totems/${id}`);
      setTotems(totems.filter(t => t.id !== id));
      setUsesMockData(false);
      return true;
    } catch (err: any) {
      const backendMessage = err?.response?.data?.message || err?.response?.data?.error;
      const message = backendMessage || err?.message || 'Erro ao remover totem';
      setError(message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Atualiza rapidamente o status online/offline/manutenção
   */
  const setTotemStatus = async (id: string, status: Totem['status']): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      if (isFranchiseMode) {
        await apiClient.put(
          `/api/franchises/${encodeURIComponent(normalizedFranchiseId)}/totem-template/totems/${encodeURIComponent(id)}`,
          { status }
        );
        setTotems((prev) => prev.map((t) => (t.id === id ? { ...t, status, lastUpdate: new Date() } : t)));
        setUsesMockData(false);
        return true;
      }

      const response = await apiClient.patch(`/api/totems/${id}/status`, { status });
      const updated = (response.data?.data ?? response.data) as Totem;
      setTotems(totems.map(t => (t.id === id ? updated : t)));
      setUsesMockData(false);
      return true;
    } catch (err: any) {
      const backendMessage = err?.response?.data?.message || err?.response?.data?.error;
      const message = backendMessage || err?.message || 'Erro ao atualizar status do totem';
      setError(message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Atualiza a configuração de um totem
   */
  const updateTotemConfig = async (totemId: string, config: Partial<TotemConfig>): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      if (isFranchiseMode) {
        await apiClient.put(`/api/franchises/${encodeURIComponent(normalizedFranchiseId)}/totem-template/config`, config);
        setUsesMockData(false);
        return true;
      }
      await apiClient.put(`/api/totems/${totemId}/config`, config);
      setUsesMockData(false);
      return true;
    } catch (err: any) {
      const backendMessage = err?.response?.data?.message || err?.response?.data?.error;
      const message = backendMessage || err?.message || 'Erro ao atualizar configuração do totem';
      setError(message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Obtém estatísticas de status dos totens
   */
  const getTotemStats = () => {
    const online = totems.filter(t => t.status === 'online').length;
    const offline = totems.filter(t => t.status === 'offline').length;
    const maintenance = totems.filter(t => t.status === 'maintenance').length;
    
    return { total: totems.length, online, offline, maintenance };
  };

  useEffect(() => {
    fetchTotems();
  }, [fetchTotems]);

  return {
    totems,
    loading,
    error,
    usesMockData,
    fetchTotems,
    fetchTotem,
    createTotem,
    resetActivationCode,
    unbindDevice,
    updateTotem,
    deleteTotem,
    setTotemStatus,
    updateTotemConfig,
    getTotemStats,
  };
};
