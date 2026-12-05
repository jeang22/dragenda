import { useEffect, useMemo, useState } from 'react';
import { Loader2, Save, Upload, Settings2, Image as ImageIcon, Clock, Volume2, VolumeX, MonitorPlay, MousePointerClick, Info } from 'lucide-react';
import { totemConfigAPI } from '@/agenda/api/companyApi';
import { T } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';
import { IdleConfig, IdleMediaItem, MediaType } from './IdleScreenTab.types';
import { CardSection, DEFAULT_IDLE, MediaCard, OptionToggle } from './IdleScreenTab.shared';

export function IdleScreenTab({ totem }: { totem: any }) {
  const [idleConfig, setIdleConfig] = useState<IdleConfig>(DEFAULT_IDLE);
  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const companyId = totem?.company_id || totem?.companyId;

  useEffect(() => {
    const stored = totem?.config?.settings?.idleScreen;
    if (stored) {
      setIdleConfig({
        enabled: stored.enabled ?? DEFAULT_IDLE.enabled,
        timeoutSeconds: stored.timeoutSeconds ?? stored.screensaverTimeoutSeconds ?? DEFAULT_IDLE.timeoutSeconds,
        returnToHomeOnTouch: stored.returnToHomeOnTouch ?? true,
        playAudio: stored.playAudio ?? false,
        playlist: Array.isArray(stored.playlist)
          ? stored.playlist.map((item: any, index: number) => ({
              id: item.id || item.key || `${index}-${item.url}` || `${Date.now()}-${index}`,
              type: item.type === 'video' ? 'video' : 'image',
              url: item.url,
              key: item.key,
              durationSeconds: item.durationSeconds ?? item.duration ?? (item.type === 'image' ? 10 : null),
            }))
          : [],
      });
      setHasChanges(false);
    }
  }, [totem]);

  const updateIdleConfig = (key: keyof IdleConfig, value: any) => {
    setIdleConfig((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleSave = async () => {
    if (!totem?.id) return;
    setIsSaving(true);
    try {
      await totemConfigAPI.updateConfig(totem.id, {
        __franchiseId: (totem as any)?.franchiseId,
        idleTimeout: idleConfig.timeoutSeconds,
        settings: {
          idleScreen: {
            enabled: idleConfig.enabled,
            timeoutSeconds: idleConfig.timeoutSeconds,
            returnToHomeOnTouch: idleConfig.returnToHomeOnTouch,
            playAudio: idleConfig.playAudio,
            playlist: idleConfig.playlist,
          },
        },
      });

      window.dispatchEvent(new CustomEvent('totem-config-updated'));
      setHasChanges(false);
      alert('Tela ociosa salva com sucesso!');
    } catch (error) {
      appLogger.error('[IdleScreen] Erro ao salvar', error);
      alert('Erro ao salvar a tela ociosa');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpload = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,video/*';
    input.onchange = async (e: any) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (!totem?.id) {
        alert('Totem não encontrado');
        return;
      }

      if (!companyId) {
        alert(`${T.business} não encontrado para upload`);
        return;
      }

      setIsUploading(true);
      try {
        const uploadResult = await totemConfigAPI.uploadMedia(companyId, totem.id, file);
        if (!uploadResult?.success || !uploadResult?.url) {
          throw new Error(uploadResult?.message || 'Upload falhou');
        }

        const mediaType: MediaType = file.type?.startsWith('video') ? 'video' : 'image';
        const newItem: IdleMediaItem = {
          id: uploadResult.filename || uploadResult.key || uploadResult.url || `${Date.now()}`,
          type: mediaType,
          url: uploadResult.url,
          key: uploadResult.filename || uploadResult.key,
          durationSeconds: mediaType === 'image' ? 10 : null,
        };

        setIdleConfig((prev) => ({ ...prev, playlist: [...prev.playlist, newItem] }));
        setHasChanges(true);
        alert('Mídia adicionada ao screensaver');
      } catch (error: any) {
        appLogger.error('[IdleScreen] Upload error', error);
        alert(error?.message || 'Erro ao enviar mídia');
      } finally {
        setIsUploading(false);
      }
    };
    input.click();
  };

  const handleRemove = (id: string) => {
    setIdleConfig((prev) => ({ ...prev, playlist: prev.playlist.filter((item) => item.id !== id) }));
    setHasChanges(true);
  };

  const handleDurationChange = (id: string, value: number) => {
    setIdleConfig((prev) => ({
      ...prev,
      playlist: prev.playlist.map((item) => (item.id === id ? { ...item, durationSeconds: value } : item)),
    }));
    setHasChanges(true);
  };

  const timeOptions = useMemo(() => {
    const base = [5, 10, 30, 60, 120, 180, 240, 300, 600];
    if (!base.includes(idleConfig.timeoutSeconds)) {
      base.push(idleConfig.timeoutSeconds);
    }
    return base
      .filter((v) => Number.isFinite(v) && v > 0)
      .sort((a, b) => a - b);
  }, [idleConfig.timeoutSeconds]);

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-in fade-in duration-500">
      {/* --- Action Header --- */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-indigo-50 rounded-xl text-indigo-600">
            <MonitorPlay className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 leading-tight">Configurações de Tela Ociosa</h2>
            <p className="text-sm font-medium text-slate-500">Controle o protetor de tela e conteúdos multimídia do totem.</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3 w-full sm:w-auto">
          {hasChanges && (
            <span className="text-xs font-bold text-amber-600 bg-amber-50 px-3 py-1.5 rounded-full border border-amber-100 animate-pulse">
              Alterações pendentes
            </span>
          )}
          <button
            onClick={handleSave}
            disabled={!hasChanges || isSaving}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-bold transition-all hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed shadow-lg shadow-slate-900/10 active:scale-95"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Salvar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* --- Sidebar Config --- */}
        <div className="lg:col-span-1 space-y-6">
          <CardSection title="Comportamento" icon={<Settings2 className="w-4 h-4" />}>
            <div className="space-y-6">
              {/* Status Toggle */}
              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-100 transition-colors hover:bg-slate-100/50">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-slate-800">Status do Screensaver</p>
                  <p className="text-xs text-slate-500">Ativar ou desativar o modo ocioso</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={idleConfig.enabled}
                    onChange={(e) => updateIdleConfig('enabled', e.target.checked)}
                  />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              {/* Timeout Input */}
              <div className="space-y-2 px-1">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5" /> Tempo de Espera
                </label>
                <select
                  value={idleConfig.timeoutSeconds}
                  onChange={(e) => updateIdleConfig('timeoutSeconds', Number(e.target.value))}
                  className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-700 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all cursor-pointer hover:border-slate-300"
                >
                  {timeOptions.map((seconds) => (
                    <option key={seconds} value={seconds}>
                      {seconds < 60 ? `${seconds} segundos` : `${Math.round(seconds / 60)} minuto${seconds === 60 ? '' : 's'}`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Functional Options */}
              <div className="space-y-3 px-1">
                <OptionToggle 
                  icon={<MousePointerClick className="w-4 h-4" />}
                  label="Resetar ao tocar"
                  description="Volta para Home em qualquer toque"
                  checked={idleConfig.returnToHomeOnTouch}
                  onChange={(checked) => updateIdleConfig('returnToHomeOnTouch', checked)}
                />
                <OptionToggle 
                  icon={idleConfig.playAudio ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  label="Som dos vídeos"
                  description="Permitir áudio durante a reprodução"
                  checked={idleConfig.playAudio}
                  onChange={(checked) => updateIdleConfig('playAudio', checked)}
                />
              </div>
            </div>
          </CardSection>

          <div className="p-5 bg-indigo-600 rounded-2xl text-white shadow-xl shadow-indigo-200 relative overflow-hidden group">
            <div className="relative z-10 space-y-2">
              <p className="text-xs font-bold text-indigo-200 uppercase tracking-widest">Dica de Performance</p>
              <p className="text-sm font-medium leading-relaxed">
                Prefira vídeos curtos ou imagens leves para garantir que o totem permaneça fluido e responsivo.
              </p>
            </div>
            <MonitorPlay className="absolute -right-4 -bottom-4 w-24 h-24 text-white opacity-10 group-hover:scale-110 transition-transform duration-500" />
          </div>
        </div>

        {/* --- Playlist Content --- */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">Mídias do Playlist</h3>
                <span className="bg-slate-100 text-slate-500 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-tighter">
                  {idleConfig.playlist.length} itens
                </span>
              </div>
              <button
                onClick={handleUpload}
                disabled={isUploading}
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-700 border border-indigo-100 rounded-xl text-sm font-bold transition-all hover:bg-indigo-100 active:scale-95 disabled:opacity-50"
              >
                {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {isUploading ? 'Enviando...' : 'Adicionar mídia'}
              </button>
            </div>

            <div className="p-6">
              {idleConfig.playlist.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 border-2 border-dashed border-slate-100 rounded-3xl bg-slate-50/50">
                  <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center shadow-sm text-slate-300 mb-4">
                    <ImageIcon className="w-8 h-8" />
                  </div>
                  <p className="text-sm font-bold text-slate-500">Nenhuma mídia configurada</p>
                  <p className="text-xs text-slate-400 mt-1">Faça upload de fotos ou vídeos para o protetor de tela.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {idleConfig.playlist.map((item) => (
                    <MediaCard 
                      key={item.id}
                      item={item}
                      onRemove={() => handleRemove(item.id)}
                      onDurationChange={(val) => handleDurationChange(item.id, val)}
                    />
                  ))}
                </div>
              )}
            </div>
            
            <div className="px-6 py-4 bg-slate-50/50 border-t border-slate-100 flex items-center gap-3">
              <Info className="w-4 h-4 text-slate-400 shrink-0" />
              <p className="text-[11px] text-slate-500 font-medium leading-normal">
                Os conteúdos serão reproduzidos em loop. Imagens ficam estáticas pelo tempo definido e vídeos rodam até o final.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}