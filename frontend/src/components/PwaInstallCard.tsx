import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { PwaInstallButton } from '@/components/PwaInstallButton';
import { getDeferredInstallPrompt, isRunningAsPwa, type BeforeInstallPromptEvent } from '@/pwa/pwa';

type PwaInstallCardProps = {
  appName: string;
  buttonLabel?: string;
};

export function PwaInstallCard({ appName, buttonLabel = 'Baixar aplicativo' }: PwaInstallCardProps) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(() => getDeferredInstallPrompt());
  const installed = useMemo(() => isRunningAsPwa(), []);

  useEffect(() => {
    const cached = getDeferredInstallPrompt();
    if (cached) {
      setDeferred(cached);
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      setDeferred(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferred(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  return (
    <div
      style={{
        margin: '0 16px 14px',
        padding: 16,
        borderRadius: 16,
        border: '1px solid rgba(0,0,0,.07)',
        background: 'linear-gradient(135deg, #FFFFFF 0%, #F8FBFF 100%)',
        boxShadow: '0 2px 8px rgba(0,0,0,.05)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: '1 1 260px' }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: '#DBEAFE',
              color: '#1D4ED8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Download size={20} />
          </div>

          <div style={{ minWidth: 0 }}>
            <p style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 800, color: '#0D1117' }}>Baixar aplicativo</p>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: '#6B7280' }}>
              {installed
                ? `${appName} ja esta instalado neste dispositivo.`
                : `Instale o ${appName} como PWA para abrir mais rapido, em tela cheia e com acesso direto pela tela inicial.`}
            </p>
          </div>
        </div>

        <div style={{ flexShrink: 0 }}>
          {installed ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 40,
                padding: '0 14px',
                borderRadius: 999,
                background: '#DCFCE7',
                color: '#166534',
                fontSize: 13,
                fontWeight: 800,
              }}
            >
              Aplicativo instalado
            </span>
          ) : deferred ? (
            <PwaInstallButton label={buttonLabel} />
          ) : null}
        </div>
      </div>

      {!installed && !deferred ? (
        <p style={{ margin: '14px 0 0', fontSize: 12, lineHeight: 1.6, color: '#64748B' }}>
          Se o botao ainda nao aparecer, abra no Chrome ou Edge e use o menu do navegador para selecionar Instalar app.
          No iPhone ou iPad, use Compartilhar e depois Adicionar a Tela de Inicio.
        </p>
      ) : null}
    </div>
  );
}