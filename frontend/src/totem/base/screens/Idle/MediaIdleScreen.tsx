import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { idlePlaylist } from '@/totem/base/config/content';
import { useTotemRuntime } from '@/totem/base/contexts/TotemRuntimeContext';
import { buildTotemPath } from '@/totem/base/utils/totemPaths';
import { buildWeightedSequence } from '@/utils/weightedPlaylist';
import { MonitorPlay, Hand } from 'lucide-react';
import { appLogger } from '@/utils/logger';
import { ActiveMedia } from './MediaIdleScreen.types';
import { normalizeMediaUrl } from './MediaIdleScreen.normalizeMediaUrl';

export function MediaIdleScreen() {
  const navigate = useNavigate();
  const { slug } = useParams();
  const { totemConfig, companyId, totemSlug } = useTotemRuntime();

  const base = slug
    ? ({ kind: 'public', slug } as const)
    : ({ kind: 'totem', companyId, totemSlug } as const);

  const idleSettings = (totemConfig as any)?.settings?.idleScreen || {};
  const pageDefaults = (totemConfig as any)?.settings?.pageDefaults || {};
  const returnToHomeOnTouch = idleSettings.returnToHomeOnTouch !== false;
  const playlist = idleSettings.playlist && idleSettings.playlist.length > 0 ? idleSettings.playlist : idlePlaylist;

  const normalized = useMemo<ActiveMedia[]>(() => {
    const base = (playlist || [])
      .map((item: any, idx: number) => {
        const type = item.type === 'video' ? 'video' : item.type === 'audio' ? 'audio' : 'image';
        const src = item.url || item.src;
        if (!src) return null;
        const durationMs = item.durationMs ?? (item.durationSeconds ? item.durationSeconds * 1000 : item.duration ? item.duration * 1000 : 10000);
        return {
          value: {
            id: item.id || item.key || `media-${idx}`,
            type,
            src,
            caption: item.caption,
            overlayText: item.overlayText,
            duration: durationMs,
          } as ActiveMedia,
          weight: Number(item.weight),
        };
      })
      .filter(Boolean) as Array<{ value: ActiveMedia; weight: number }>;

    // Expande a sequência pelo peso: itens com peso maior aparecem mais vezes
    // por ciclo, espalhados. Peso ausente = 1 (comportamento original).
    return buildWeightedSequence(base);
  }, [playlist]);

  const [index, setIndex] = useState(0);
  const [videoVisible, setVideoVisible] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoRetryRef = useRef(0);
  const videoLastTimeRef = useRef(0);
  const videoStalledTicksRef = useRef(0);

  const logMedia = useCallback((type: string, payload: Record<string, unknown> = {}, level: 'log' | 'warn' = 'log') => {
    try {
      const fn = level === 'warn' ? appLogger.warn : appLogger.info;
      fn(type, { timestamp: new Date().toISOString(), ...payload });
    } catch {
      // ignore logging failures
    }
  }, []);

  const goNext = useCallback(() => {
    setIndex((prev) => (prev + 1) % normalized.length);
  }, [normalized.length]);

  const playCurrentHtmlVideo = useCallback((reason: string) => {
    const video = videoRef.current;
    const current = normalized[index];
    if (!video || !current || current.type !== 'video') return;
    const src = normalizeMediaUrl(current.src) || current.src;

    try {
      video.muted = false;
      video.defaultMuted = false;
      video.volume = 1;
      video.playsInline = true;
      logMedia('MEDIA_LOAD_START', {
        reason,
        src,
        mediaId: current.id,
        mediaType: current.type,
        muted: video.muted,
        volume: video.volume,
        readyState: video.readyState,
        networkState: video.networkState,
        paused: video.paused,
        currentTime: video.currentTime,
      });

      const result = video.play();
      if (result && typeof result.catch === 'function') {
        result
          .then(() => {
            logMedia('MEDIA_PLAYING', {
              reason,
              src,
              mediaId: current.id,
              currentTime: video.currentTime,
              readyState: video.readyState,
            });
          })
          .catch((err) => {
            logMedia('MEDIA_ERROR', {
              reason,
              src,
              mediaId: current.id,
              errorCode: 'play_promise_rejected',
              name: String((err as any)?.name || ''),
              message: String((err as any)?.message || err || ''),
            }, 'warn');
          });
      }
    } catch (err) {
      logMedia('MEDIA_ERROR', { reason, src, mediaId: current.id, errorCode: 'play_exception', error: String((err as any)?.message || err) }, 'warn');
    }
  }, [index, logMedia, normalized]);

  useEffect(() => {
    if (!normalized.length) return;
    const current = normalized[index];
    if (current?.type === 'video' || current?.type === 'audio') return;
    const timer = setTimeout(() => {
      goNext();
    }, current?.duration ?? 8000);
    return () => clearTimeout(timer);
  }, [goNext, index, normalized]);

  const handleExit = useCallback(() => {
    if (!returnToHomeOnTouch) return;
    navigate(buildTotemPath(base));
  }, [returnToHomeOnTouch, navigate, base]);

  useEffect(() => {
    if (idleSettings.enabled === false) {
      navigate(buildTotemPath(base));
    }
  }, [idleSettings.enabled, navigate, base]);

  useEffect(() => {
    if ((normalized[index]?.type === 'video' || normalized[index]?.type === 'audio') && videoRef.current) {
      try {
        videoRef.current.muted = false;
        videoRef.current.defaultMuted = false;
        videoRef.current.volume = 1;
        playCurrentHtmlVideo('media_or_audio_changed');
      } catch {
        // fail silently se bloqueado pelo browser
      }
    }
  }, [index, normalized, playCurrentHtmlVideo]);

  useEffect(() => {
    const current = normalized[index];
    if (!current || (current.type !== 'video' && current.type !== 'audio')) return;

    setVideoVisible(false);
    videoRetryRef.current = 0;
    videoLastTimeRef.current = 0;
    videoStalledTicksRef.current = 0;

    const startTimer = window.setTimeout(() => {
      playCurrentHtmlVideo('initial_timer');
    }, 120);

    const watchdog = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.ended || video.error) return;

      const details = {
        src: current.src,
        readyState: video.readyState,
        networkState: video.networkState,
        paused: video.paused,
        currentTime: Number(video.currentTime || 0),
        muted: video.muted,
      };

      if (video.paused) {
        logMedia('MEDIA_ERROR', { ...details, mediaId: current.id, errorCode: 'paused_observed' }, 'warn');
        return;
      }

      const currentTime = Number(video.currentTime || 0);
      const advanced = currentTime > videoLastTimeRef.current + 0.05;
      videoLastTimeRef.current = currentTime;

      if (advanced) {
        videoStalledTicksRef.current = 0;
        return;
      }

      if (video.readyState >= 2) {
        videoStalledTicksRef.current += 1;
      }

      if (videoStalledTicksRef.current >= 3 && videoRetryRef.current < 1) {
        videoRetryRef.current += 1;
        videoStalledTicksRef.current = 0;
        logMedia('MEDIA_ERROR', {
          ...details,
          mediaId: current.id,
          errorCode: 'stalled_retry',
          attempt: videoRetryRef.current,
        }, 'warn');
        window.setTimeout(() => playCurrentHtmlVideo('stalled_reload'), 120);
      }
    }, 1500);

    return () => {
      window.clearTimeout(startTimer);
      window.clearInterval(watchdog);
    };
  }, [index, logMedia, normalized, playCurrentHtmlVideo]);

  const current = normalized[index];
  const currentSrc = current ? normalizeMediaUrl(current.src) || current.src : '';

  useEffect(() => {
    setVideoVisible(current?.type !== 'video' && current?.type !== 'audio');
  }, [current?.id, current?.type, currentSrc]);

  const backgroundColor = String(pageDefaults.backgroundColor || '#0f172a');
  const backgroundImage = normalizeMediaUrl(pageDefaults.backgroundImage);
  const logoUrl = normalizeMediaUrl(pageDefaults.logoUrl || (totemConfig as any)?.logo);
  const logoBackgroundEnabled = (pageDefaults as any).logoBackgroundEnabled === true;
  const logoBackgroundColor = String((pageDefaults as any).logoBackgroundColor || '#ffffff');

  // EMPTY STATE: Nenhuma mídia configurada
  if (!current) {
    return (
      <div
        className="flex min-h-screen w-full items-center justify-center font-sans relative overflow-hidden"
        style={{
          backgroundColor,
          ...(backgroundImage
            ? {
                backgroundImage: `url(${backgroundImage})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
              }
            : null),
        }}
        onClick={handleExit}
      >
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md z-0" />
        
        <div className="relative z-10 flex flex-col items-center justify-center p-12 max-w-2xl text-center bg-white/10 border border-white/20 rounded-[40px] shadow-2xl animate-in fade-in zoom-in duration-500">
          {logoUrl ? (
            <div
              className="mb-8 rounded-[28px] px-5 py-4 shadow-2xl border border-white/25"
              style={logoBackgroundEnabled ? { backgroundColor: logoBackgroundColor } : undefined}
            >
              <img src={logoUrl} alt="Logo" className="h-32 w-auto object-contain drop-shadow-xl" />
            </div>
          ) : (
            <div className="w-24 h-24 bg-white/10 rounded-full flex items-center justify-center mb-8 border border-white/20">
              <MonitorPlay className="w-12 h-12 text-white/80" />
            </div>
          )}
          
          <h2 className="text-3xl font-bold text-white mb-4 tracking-tight drop-shadow-md">
            Terminal em Espera
          </h2>
          <p className="text-lg text-white/70 font-medium leading-relaxed mb-10">
            Nenhuma mídia foi configurada para exibição durante o modo ocioso. Configure a playlist no painel administrativo.
          </p>

          {returnToHomeOnTouch && (
            <button
              onClick={handleExit}
              className="group flex items-center justify-center gap-3 bg-white text-slate-900 px-8 py-4 rounded-2xl font-bold text-lg shadow-lg hover:scale-105 active:scale-95 transition-all focus:outline-none focus:ring-4 focus:ring-white/50"
            >
              <Hand className="w-5 h-5 text-indigo-600 group-hover:animate-pulse" /> 
              Tocar para Iniciar
            </button>
          )}
        </div>
      </div>
    );
  }

  // ACTIVE MEDIA STATE: Vídeo ou Imagem
  return (
    <div
      className="relative min-h-screen w-screen overflow-hidden bg-black cursor-pointer group"
      onClick={handleExit}
      onTouchStart={handleExit}
      role="button"
      tabIndex={0}
      aria-label="Tocar para iniciar o atendimento"
    >
      {/* MEDIA LAYER */}
      {current.type === 'video' || current.type === 'audio' ? (
        <video
          key={`${current.id}-${index}`}
          ref={videoRef}
          src={currentSrc}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-150 ${current.type === 'audio' || videoVisible ? 'opacity-100' : 'opacity-0'}`}
          autoPlay
          loop={normalized.length <= 1}
          preload="auto"
          playsInline
          controls={false}
          disablePictureInPicture
          onLoadedMetadata={() => playCurrentHtmlVideo('loadedmetadata')}
          onCanPlay={() => playCurrentHtmlVideo('canplay')}
          onPlaying={() => {
            const video = videoRef.current;
            logMedia('MEDIA_PLAYING', {
              src: currentSrc,
              mediaId: current.id,
              mediaType: current.type,
              currentTime: video?.currentTime ?? null,
              readyState: video?.readyState ?? null,
              muted: video?.muted ?? null,
            });
          }}
          onTimeUpdate={() => {
            const video = videoRef.current;
            if (video && video.currentTime > 0.35) setVideoVisible(true);
          }}
          onEnded={() => {
            logMedia('MEDIA_PLAYLIST_CONTINUED', { mediaId: current.id, src: currentSrc, reason: 'ended' });
            setVideoVisible(false);
            if (normalized.length > 1) goNext();
          }}
          onError={() => {
            const errorCode = videoRef.current?.error?.code ?? null;
            logMedia('MEDIA_ERROR', {
              src: currentSrc,
              mediaId: current.id,
              mediaType: current.type,
              errorCode,
            }, 'warn');
            logMedia('MEDIA_ERROR_CODE', { mediaId: current.id, src: currentSrc, errorCode }, 'warn');
            if (normalized.length > 1) {
              logMedia('MEDIA_SKIPPED', { mediaId: current.id, src: currentSrc, nextIndex: (index + 1) % normalized.length }, 'warn');
              goNext();
            }
          }}
        />
      ) : (
        <img
          key={`${current.id}-${index}`}
          src={currentSrc}
          alt={current.caption ?? 'Mídia de descanso'} 
          className="absolute inset-0 h-full w-full object-cover animate-in fade-in duration-1000 transition-transform duration-[10000ms] ease-linear scale-100 hover:scale-105" 
          onLoad={() => logMedia('MEDIA_PLAYING', { mediaId: current.id, mediaType: 'image', src: currentSrc })}
          onError={() => {
            logMedia('MEDIA_ERROR', { mediaId: current.id, mediaType: 'image', src: currentSrc, errorCode: 'image_load_failed' }, 'warn');
            if (normalized.length > 1) {
              logMedia('MEDIA_SKIPPED', { mediaId: current.id, src: currentSrc, nextIndex: (index + 1) % normalized.length }, 'warn');
              goNext();
            }
          }}
        />
      )}

      {/* OVERLAY DE INTERAÇÃO (Sutil, aparece mais no hover/idle se configurado) */}
      {returnToHomeOnTouch && (
        <div className="absolute inset-x-0 bottom-0 p-12 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col items-center justify-end z-20 pointer-events-none opacity-80 group-hover:opacity-100 transition-opacity duration-500">
           <div className="flex items-center gap-4 bg-white/20 backdrop-blur-md border border-white/30 px-8 py-4 rounded-[32px] shadow-2xl animate-pulse">
             <Hand className="w-8 h-8 text-white" />
             <span className="text-2xl font-bold text-white tracking-wide uppercase drop-shadow-md">
               Toque na tela para atendimento
             </span>
           </div>
        </div>
      )}

      {/* TEXTOS SOBREPOSTOS OPCIONAIS (Se configurados na mídia) */}
      {(current.caption || current.overlayText) && (
        <div className="absolute inset-x-0 top-0 p-12 bg-gradient-to-b from-black/70 to-transparent z-10 pointer-events-none">
          {current.overlayText && (
            <h1 className="text-5xl md:text-7xl font-black text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.5)] tracking-tight leading-tight max-w-5xl">
              {current.overlayText}
            </h1>
          )}
          {current.caption && (
            <p className="text-2xl md:text-3xl font-medium text-white/90 drop-shadow-md mt-4 max-w-4xl">
              {current.caption}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
