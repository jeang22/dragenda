import { useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { appLogger } from '@/utils/logger';

interface UseInactivityTimeoutProps {
  /**
   * Tempo em milissegundos para voltar à tela inicial (Welcome)
   * @default 60000 (1 minuto)
   */
  welcomeTimeout?: number;
  
  /**
   * Tempo em milissegundos para entrar no modo screensaver
   * Configurável via painel
   * @default 300000 (5 minutos)
   */
  screensaverTimeout?: number;
  
  /**
   * Rota atual para detectar se já está na Welcome
   */
  currentPath?: string;
  
  /**
   * Callback executado ao atingir timeout de screensaver
   */
  onScreensaver?: () => void;
}

/**
 * Hook para gerenciar timeouts de inatividade no totem
 * 
 * Comportamento:
 * 1. Após 1min sem interação: volta para Welcome (/totem/:companyId/:totemSlug)
 * 2. Após X min configurável: entra em modo screensaver/mídias
 */
export function useInactivityTimeout({
  welcomeTimeout = 60000, // 1 minuto
  screensaverTimeout = 300000, // 5 minutos
  currentPath,
  onScreensaver
}: UseInactivityTimeoutProps = {}) {
  const navigate = useNavigate();
  const { companyId, totemSlug } = useParams();
  
  const welcomeTimerRef = useRef<number | null>(null);
  const screensaverTimerRef = useRef<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  // Limpa todos os timers
  const clearTimers = useCallback(() => {
    if (welcomeTimerRef.current) {
      window.clearTimeout(welcomeTimerRef.current);
      welcomeTimerRef.current = null;
    }
    if (screensaverTimerRef.current) {
      window.clearTimeout(screensaverTimerRef.current);
      screensaverTimerRef.current = null;
    }
  }, []);

  // Reseta os timers de inatividade
  const resetTimers = useCallback(() => {
    clearTimers();
    lastActivityRef.current = Date.now();

    const hasTotemParams = Boolean(companyId && totemSlug);
    const isIdleRoute = Boolean(currentPath && currentPath.includes('/idle'));
    const isScreensaverRoute = Boolean(currentPath && (currentPath.includes('/screensaver') || currentPath.includes('/idle')));

    // Timer para voltar ao Welcome
    welcomeTimerRef.current = window.setTimeout(() => {
      if (!hasTotemParams) return;
      if (isIdleRoute) return;

      const welcomePath = `/totem/${companyId}/${totemSlug}`;

      // Só navega se não estiver já na tela Welcome e não estiver no screensaver/idle
      if (currentPath && currentPath !== welcomePath && !isScreensaverRoute) {
        appLogger.log('[INACTIVITY] 1min sem interação - voltando para Welcome');
        navigate(welcomePath);
      }
    }, welcomeTimeout);

    // Timer para screensaver
    screensaverTimerRef.current = window.setTimeout(() => {
      if (isScreensaverRoute) return;
      appLogger.log('[INACTIVITY] Timeout atingido - entrando em modo screensaver');
      if (onScreensaver) {
        onScreensaver();
      } else {
        // Fallback: navega para rota de idle (screensaver)
        if (!hasTotemParams) return;
        navigate(`/totem/${companyId}/${totemSlug}/idle`);
      }
    }, screensaverTimeout);
  }, [companyId, totemSlug, welcomeTimeout, screensaverTimeout, currentPath, navigate, onScreensaver, clearTimers]);

  // Detecta atividade do usuário
  const handleActivity = useCallback(() => {
    resetTimers();
  }, [resetTimers]);

  useEffect(() => {
    // Eventos que indicam atividade
    const events = ['mousedown', 'mousemove', 'keydown', 'touchstart', 'scroll', 'click'];

    // Adiciona listeners
    events.forEach(event => {
      window.addEventListener(event, handleActivity);
    });

    // Inicia os timers
    resetTimers();

    // Cleanup
    return () => {
      events.forEach(event => {
        window.removeEventListener(event, handleActivity);
      });
      clearTimers();
    };
  }, [handleActivity, resetTimers, clearTimers]);

  return {
    resetTimers,
    clearTimers,
    lastActivity: lastActivityRef.current
  };
}
