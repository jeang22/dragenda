import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { disconnectInstagram, getInstagramAccount, getInstagramConnectUrl, type InstagramAccountStatus } from '@/agenda/services/instagram.service';

/** Conecta o Instagram profissional do estúdio para o bot responder as DMs. */
export function InstagramConnectCard() {
  const [st, setSt] = useState<InstagramAccountStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => getInstagramAccount().then((r) => setSt(r)).catch(() => setSt(null));

  useEffect(() => {
    void load();
    const params = new URLSearchParams(window.location.search);
    const result = params.get('instagram');
    if (result) {
      if (result === 'ok') toast.success('Instagram conectado.');
      else toast.error('Não consegui conectar o Instagram. Tente de novo.');
      params.delete('instagram');
      const qs = params.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    }
  }, []);

  if (!st) return null;

  const connect = async () => {
    setBusy(true);
    try {
      const r = await getInstagramConnectUrl(window.location.pathname);
      window.location.assign(r.url);
    } catch {
      toast.error('Integração com Instagram indisponível.');
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm('Desconectar o Instagram? O bot para de responder as DMs.')) return;
    setBusy(true);
    try {
      await disconnectInstagram();
      toast.success('Instagram desconectado.');
      await load();
    } catch {
      toast.error('Erro ao desconectar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/60 p-4 sm:p-6 w-full space-y-3">
      <div>
        <span className="block text-sm font-bold text-slate-900">Instagram</span>
        <span className="block text-xs text-slate-500">O bot responde as DMs com a mesma triagem, orçamento e agendamento do WhatsApp.</span>
      </div>

      {!st.available ? (
        <p className="ui-alert text-xs text-slate-600">Integração com Instagram indisponível.</p>
      ) : st.connected ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-slate-700">
            Conectado como <strong>@{st.username || 'conta'}</strong>
          </span>
          <button type="button" onClick={() => void disconnect()} disabled={busy} className="ui-btn min-h-[44px] px-4 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 disabled:opacity-50">
            Desconectar
          </button>
        </div>
      ) : (
        <>
          <p className="text-xs text-slate-500">Precisa ser uma conta profissional (Empresa ou Criador de conteúdo).</p>
          <button type="button" onClick={() => void connect()} disabled={busy} className="ui-btn min-h-[44px] w-full rounded-xl bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">
            Conectar Instagram
          </button>
        </>
      )}
    </div>
  );
}
