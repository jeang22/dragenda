import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { activateTotem } from '@/totem/public/api';
import { getOrCreateDeviceId, setSession } from '@/totem/public/deviceStorage';
import { isViaAndroidApp, logTotemAndroidLink, notifyAndroidTotemBound } from '@/totem/public/androidTotemApp';

export function ActivateTotemScreen({
  slug,
  companyId,
  onActivated,
}: {
  slug: string;
  companyId?: string;
  onActivated: (result?: any) => void;
}) {
  const navigate = useNavigate();
  const deviceId = useMemo(() => getOrCreateDeviceId(slug), [slug]);
  const [loading, setLoading] = useState(false);

  const handleBind = async () => {
    if (loading) return;

    setLoading(true);
    try {
      const result = await activateTotem(slug, {
        deviceId,
        companyId,
      });
      const resolvedDeviceId = String(result.deviceId || deviceId).trim();

      setSession({
        slug,
        deviceId: resolvedDeviceId,
        deviceToken: result.deviceToken,
        refreshToken: result.refreshToken,
        segment: result.segment,
        totemId: result.totemId,
        companyId: result.companyId,
      });

      logTotemAndroidLink('TOTEM_BIND_SUCCESS', {
        companyId: result.companyId || companyId || null,
        totemSlug: slug,
        totemId: result.totemId || null,
        recoveredFromLockedBinding: Boolean(result.recoveredFromLockedBinding),
      });

      toast.success('Totem vinculado com sucesso!');
      onActivated(result);

      const resolvedCompanyId = String(result.companyId || companyId || '').trim();
      if (resolvedCompanyId && isViaAndroidApp()) {
        const finalPath = `/totem/${encodeURIComponent(resolvedCompanyId)}/${encodeURIComponent(slug)}?viaApp=1`;
        const finalUrl = `${window.location.origin}${finalPath}`;
        logTotemAndroidLink('TOTEM_AFTER_BIND_REDIRECT_START', {
          companyId: resolvedCompanyId,
          totemSlug: slug,
          finalUrl,
        });
        notifyAndroidTotemBound({
          companyId: resolvedCompanyId,
          totemId: result.totemId,
          totemSlug: slug,
          segment: result.segment,
          deviceId: resolvedDeviceId,
          token: result.deviceToken,
          refreshToken: result.refreshToken,
          finalUrl,
          displayMode: 'kiosk_portrait',
          safeMargin: '0',
          scale: '1',
          autoStart: true,
        });
        logTotemAndroidLink('TOTEM_OPERATIONAL_SCREEN_OPENED', {
          companyId: resolvedCompanyId,
          totemSlug: slug,
        });
        navigate(finalPath, { replace: true });
        logTotemAndroidLink('TOTEM_HISTORY_REPLACE_DONE', {
          companyId: resolvedCompanyId,
          totemSlug: slug,
          finalPath,
        });
      }
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao vincular totem');
    } finally {
      setLoading(false);
    }
  };

  // Tenta vincular automaticamente ao abrir (link direto do PWA)
  useEffect(() => {
    void handleBind();
  }, [slug, companyId, deviceId]);

  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center bg-slate-950 px-6 text-white">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-6">
        <h1 className="text-2xl font-bold">Vincular Totem</h1>
        <p className="mt-2 text-sm text-white/70">
          Este totem precisa ser vinculado ao dispositivo antes de funcionar.
        </p>

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={handleBind}
            disabled={loading}
            className="mt-2 w-full rounded-xl bg-indigo-600 px-4 py-3 font-semibold disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Vinculando...' : 'Vincular Totem'}
          </button>

          <div className="pt-3 text-xs text-white/50">
            DeviceId: <span className="font-mono">{deviceId}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
