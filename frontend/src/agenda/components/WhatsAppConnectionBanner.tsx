import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { apiCall } from '@/utils/api';
import { PRODUCT } from '@/config/product';
import type { WhatsAppStatus } from '@/agenda/pages/WhatsAppPage.types';

const POLL_MS = 60_000;

/** Aviso no painel quando o WhatsApp (Baileys) caiu e há mensagens esperando na fila, ou a sessão foi deslogada. */
export function WhatsAppConnectionBanner() {
  const [status, setStatus] = useState<WhatsAppStatus | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      apiCall<WhatsAppStatus>({ endpoint: '/whatsapp/status', method: 'GET', retry: false })
        .then((s) => alive && setStatus(s ?? null))
        // Sem permissão (403) ou erro: não mostra nada.
        .catch(() => alive && setStatus(null));
    void load();
    const id = window.setInterval(load, POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  if (!status || (status.provider ?? 'baileys') !== 'baileys' || status.connected) return null;
  const state = status.runtimeState;
  // Pareando QR: a própria tela de conexão mostra. Reconectando com fila parada avisa (o laço pode durar muito).
  if (state === 'connecting') return null;
  const pending = Number(status.outboxPending || 0);
  // Quem nunca usou WhatsApp não tem fila: só avisa se há mensagem esperando ou se a sessão foi deslogada.
  if (pending === 0 && state !== 'auth_failed') return null;

  return (
    <div role="alert" className="ui-alert ui-alert-warning mb-6 items-center">
      <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden />
      <p className="flex-1">
        <strong>{state === 'reconnecting' ? 'WhatsApp reconectando.' : 'WhatsApp desconectado.'}</strong>{' '}
        {pending > 0
          ? `${pending} ${pending === 1 ? 'mensagem esperando' : 'mensagens esperando'} para sair.`
          : 'Lembretes e confirmações não estão sendo enviados.'}
      </p>
      <Link to={`${PRODUCT.basePath}/whatsapp`} className="ui-btn ui-btn-sm ui-btn-secondary shrink-0">
        Reconectar
      </Link>
    </div>
  );
}
