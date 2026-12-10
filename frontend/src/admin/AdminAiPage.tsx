import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { adminApi, errorMessage } from './adminApi';

type Provider = 'none' | 'groq' | 'gemini';
type Status = { lastError: string | null; lastErrorAt: string | null };
type TestResult = { key: string; ok: boolean; error?: string };

export function AdminAiPage() {
  const [provider, setProvider] = useState<Provider>('none');
  const [keys, setKeys] = useState('');
  const [price, setPrice] = useState('19,90');
  const [status, setStatus] = useState<Status | null>(null);
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const apply = (d: { provider: Provider; apiKeys: string[]; addonPrice: number; status: Status }) => {
    setProvider(d.provider);
    setKeys(d.apiKeys.join('\n'));
    setPrice(d.addonPrice.toFixed(2).replace('.', ','));
    setStatus(d.status);
  };

  useEffect(() => {
    adminApi
      .get('/ai')
      .then(({ data }) => apply(data.data))
      .catch((err) => toast.error(errorMessage(err, 'Erro ao carregar a IA.')))
      .finally(() => setLoading(false));
  }, []);

  const body = () => ({
    provider,
    apiKeys: keys.split(/\r?\n/).map((k) => k.trim()).filter(Boolean),
    addonPrice: Number(price.replace(',', '.')),
  });

  const run = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      toast.error(errorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const { data } = await adminApi.put('/ai', body());
      apply(data.data);
      toast.success('IA salva.');
    }, 'Erro ao salvar.');

  const test = () =>
    run(async () => {
      setResults(null);
      const { data } = await adminApi.post('/ai/test', body());
      setResults(data.data);
    }, 'Erro ao testar.');

  if (loading) return <p className="text-sm text-slate-500">Carregando…</p>;

  return (
    <section className="space-y-4 max-w-2xl">
      <h1 className="text-xl font-semibold text-slate-900">IA do Studio Time</h1>
      <p className="text-sm text-slate-500">
        Chaves usadas pelas empresas cujo plano inclui IA. Marque "IA do Studio Time inclusa" no plano.
      </p>
      <div className="ui-surface p-4 space-y-4">
        <label className="block">
          <span className="ui-label">Provedor</span>
          <select className="ui-field" value={provider} onChange={(e) => { setProvider(e.target.value as Provider); setKeys(''); setResults(null); }}>
            <option value="none">Desligada</option>
            <option value="groq">Groq</option>
            <option value="gemini">Gemini</option>
          </select>
        </label>
        {provider !== 'none' && (
          <label className="block">
            <span className="ui-label">Chaves, uma por linha, na ordem de uso</span>
            <textarea className="ui-field font-mono min-h-[140px]" value={keys} onChange={(e) => { setKeys(e.target.value); setResults(null); }} spellCheck={false} />
            <span className="ui-hint">
              No limite por minuto a chave volta no minuto seguinte; no limite diário só volta quando a cota renovar. Chaves da mesma conta dividem o limite.
            </span>
          </label>
        )}
        <label className="block">
          <span className="ui-label">Preço do adicional mostrado às empresas (R$/mês)</span>
          <input className="ui-field" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        {results && (
          <ul className="text-sm space-y-1" aria-live="polite">
            {results.map((r, i) => (
              <li key={`${i}-${r.key}`} className={r.ok ? 'text-emerald-700' : 'text-red-600'}>
                <span className="font-mono">{r.key}</span>: {r.ok ? 'funcionando' : r.error}
              </li>
            ))}
          </ul>
        )}
        {status?.lastError && (
          <p className="text-sm text-amber-700" role="status">
            Último erro: {status.lastError}
            {status.lastErrorAt && ` (${new Date(status.lastErrorAt).toLocaleString('pt-BR')})`}
          </p>
        )}
        <div className="flex gap-2 justify-end">
          {provider !== 'none' && <button className="ui-btn ui-btn-secondary" onClick={test} disabled={busy}>Testar chaves</button>}
          <button className="ui-btn ui-btn-primary" onClick={save} disabled={busy}>Salvar</button>
        </div>
      </div>
    </section>
  );
}
