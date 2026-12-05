import { useState, useMemo } from 'react';
import { useExitTransition } from '@/shared/motion/useExitTransition';
import { toast } from 'sonner';
import { apiCall } from '@/utils/api';
import { appLogger } from '@/utils/logger';
import { Undo2, Send, X } from 'lucide-react';
import { MarketingCampaign } from './MarketingPage.types';
import { Card } from './MarketingPage.dateRangeControls';
import { InputLabel, inputClasses } from './MarketingPage.shared';

export function ReactivationTab() {
  const [title, setTitle] = useState('Reativação Especial');
  const [inactiveDays, setInactiveDays] = useState<number>(15);
  const [discountPercent, setDiscountPercent] = useState<number>(10);
  const [couponExpiry, setCouponExpiry] = useState('');
  const [message, setMessage] = useState(
    'Olá! Sentimos sua falta! 🥺 Que tal voltar com um desconto especial de {discount}% em qualquer pedido? Válido até {expiry}!'
  );

  const [saving, setSaving] = useState(false);

  const [audienceOpen, setAudienceOpen] = useState(false);
  const audienceEx = useExitTransition(audienceOpen);
  const [audienceLoading, setAudienceLoading] = useState(false);
  const [audienceTotal, setAudienceTotal] = useState(0);
  const [audienceItems, setAudienceItems] = useState<Array<{ name: string | null; phone: string; daysInactive: number; lastAt: string }>>([]);
  const [audienceOffset, setAudienceOffset] = useState(0);
  const audiencePageSize = 100;

  const composedMessage = useMemo(() => {
    const expiry = String(couponExpiry || '').trim() || 'em breve';
    let out = String(message || '');
    out = out.split('{discount}').join(String(discountPercent));
    out = out.split('{expiry}').join(expiry);
    out = out.split('{inactiveDays}').join(String(inactiveDays));
    return out;
  }, [message, discountPercent, couponExpiry, inactiveDays]);

  const handleSend = async () => {
    const name = String(title || '').trim();
    const msg = String(composedMessage || '').trim();
    if (!name) return toast.error('Informe um título.');
    if (!msg) return toast.error('Mensagem vazia.');

    setSaving(true);
    try {
      const created = await apiCall<{ ok: boolean; campaign: MarketingCampaign }>({
        endpoint: '/avaliacao/marketing/campaigns',
        method: 'POST',
        data: {
          name,
          channel: 'whatsapp',
          messageText: msg,
          status: 'draft',
          filters: { kind: 'agenda_reactivation', inactiveDays },
        },
        retry: true,
      });

      const campaignId = String((created as any)?.campaign?.id || '').trim();
      if (!campaignId) throw new Error('Campanha criada sem ID');

      const queued = await apiCall<{ ok: boolean; queued: number }>({
        endpoint: `/avaliacao/marketing/campaigns/${encodeURIComponent(campaignId)}/queue`,
        method: 'POST',
        data: {},
        retry: true,
      });

      toast.success(`Campanha enfileirada: ${Number((queued as any)?.queued || 0) || 0}.`);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao enviar campanha'));
    } finally {
      setSaving(false);
    }
  };

  const loadAudience = async (opts?: { reset?: boolean }) => {
    const reset = !!opts?.reset;
    const nextOffset = reset ? 0 : audienceOffset;

    setAudienceLoading(true);
    try {
      const resp = await apiCall<{ ok: boolean; total: number; items: any[]; limit: number; offset: number }>({
        endpoint: `/avaliacao/marketing/audience/agenda-reactivation?inactiveDays=${encodeURIComponent(String(Math.max(0, inactiveDays)))}&limit=${encodeURIComponent(String(audiencePageSize))}&offset=${encodeURIComponent(String(nextOffset))}`,
        method: 'GET',
        retry: true,
      });

      const total = Number((resp as any)?.total || 0) || 0;
      const items = Array.isArray((resp as any)?.items) ? (resp as any).items : [];
      const normalized = items
        .map((i: any) => ({
          name: i?.name != null ? String(i.name) : null,
          phone: String(i?.phone || i?.phoneNorm || '').trim(),
          daysInactive: Number(i?.daysInactive || 0) || 0,
          lastAt: String(i?.lastAt || '').trim(),
        }))
        .filter((i: any) => !!i.phone);

      setAudienceTotal(total);
      setAudienceItems((prev) => (reset ? normalized : [...prev, ...normalized]));
      setAudienceOffset(nextOffset + normalized.length);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao carregar público'));
    } finally {
      setAudienceLoading(false);
    }
  };

  const handlePreview = async () => {
    setAudienceOpen(true);
    setAudienceItems([]);
    setAudienceOffset(0);
    setAudienceTotal(0);
    await loadAudience({ reset: true });
  };

  return (
    <Card className="overflow-hidden w-full">
      <div className="p-4 sm:p-6 md:p-8 w-full">
        <div className="flex items-center gap-3 sm:gap-4 mb-6 sm:mb-8">
          <div className="p-3 sm:p-4 bg-indigo-600 rounded-xl sm:rounded-2xl text-white shadow-lg shadow-indigo-200 shrink-0">
            <Undo2 className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">Reativação</h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">Recupere clientes inativos.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 w-full">
          <div className="space-y-4 sm:space-y-6 w-full">
            <div className="w-full">
              <InputLabel>Título interno</InputLabel>
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClasses} placeholder="Ex: Reativação Agosto" />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full">
              <div className="w-full">
                <InputLabel>Dias Inativos</InputLabel>
                <input
                  type="number"
                  min={0}
                  value={inactiveDays}
                  onChange={(e) => setInactiveDays(Number(e.target.value))}
                  className={inputClasses}
                  inputMode="numeric"
                />
              </div>
              <div className="w-full">
                <InputLabel>Desconto (%)</InputLabel>
                <input
                  type="number"
                  min={0}
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(Number(e.target.value))}
                  className={inputClasses}
                  inputMode="numeric"
                />
              </div>
            </div>

            <div className="w-full">
              <InputLabel>Validade (Opcional)</InputLabel>
              <input
                type="date"
                value={couponExpiry}
                onChange={(e) => setCouponExpiry(e.target.value)}
                className={inputClasses}
              />
            </div>
            
            <p className="hidden sm:block text-[11px] text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-100">
              ℹ️ O envio é processado em fila para evitar bloqueios no WhatsApp.
            </p>
          </div>

          <div className="w-full flex flex-col">
            <InputLabel>Mensagem (WhatsApp)</InputLabel>
            <textarea
              rows={8}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className={`${inputClasses} resize-none font-sans leading-relaxed flex-1`}
              placeholder="Digite a mensagem para o cliente..."
            />
            <div className="mt-3 flex flex-wrap gap-1.5 sm:gap-2 bg-slate-50 p-2 sm:p-3 rounded-xl border border-slate-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1 mr-1">Tags:</span>
              <code className="text-[10px] sm:text-xs bg-white px-2 py-1 border border-slate-200 rounded text-indigo-600 font-bold select-all">{"{discount}"}</code>
              <code className="text-[10px] sm:text-xs bg-white px-2 py-1 border border-slate-200 rounded text-indigo-600 font-bold select-all">{"{expiry}"}</code>
              <code className="text-[10px] sm:text-xs bg-white px-2 py-1 border border-slate-200 rounded text-indigo-600 font-bold select-all">{"{inactiveDays}"}</code>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-slate-50 px-4 sm:px-6 py-4 md:px-8 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-end gap-3 w-full">
        <button
          type="button"
          disabled={saving}
          onClick={() => void handlePreview()}
          className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-600 hover:bg-slate-50 transition-all active:scale-95"
        >
          Ver Público
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSend()}
          className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 shadow-md shadow-indigo-200 transition-all active:scale-95 flex items-center justify-center gap-2"
        >
          <Send className="h-4 w-4 shrink-0" />
          {saving ? 'Enviando…' : 'Disparar'}
        </button>
      </div>

      {/* Modal Audiência */}
      {audienceEx.mounted && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className={`absolute inset-0 bg-slate-900/60 backdrop-blur-sm ${audienceEx.closing ? 'motion-fade-out' : 'animate-fade-in'}`} onClick={() => setAudienceOpen(false)} />
          <div className={`relative w-full max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[85vh] ${audienceEx.closing ? 'motion-exit' : 'animate-sheet-in'}`}>
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <div className="text-base sm:text-lg font-bold text-slate-900 leading-tight">Público</div>
                <div className="text-xs text-slate-500 mt-1">
                  Inativos: <span className="font-bold text-slate-700">{inactiveDays} dias</span>
                  <span className="mx-2 text-slate-300">•</span>
                  Total: <span className="font-bold text-slate-700">{audienceTotal}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAudienceOpen(false)}
                className="h-10 w-10 flex items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 flex-1 overflow-hidden flex flex-col w-full">
              {audienceLoading && audienceItems.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-sm text-slate-500">Buscando contatos…</div>
              ) : audienceItems.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <span className="text-2xl mb-2">📭</span>
                  <p className="text-sm font-medium text-slate-700">Nenhum cliente encontrado.</p>
                  <p className="text-xs text-slate-500 mt-1">Ajuste a quantidade de dias.</p>
                </div>
              ) : (
                <div className="flex-1 overflow-hidden border border-slate-100 rounded-xl bg-white flex flex-col w-full">
                  <div className="overflow-auto flex-1 custom-scrollbar w-full">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 sticky top-0 z-10">
                        <tr>
                          <th className="px-4 py-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Cliente</th>
                          <th className="px-4 py-3 text-xs font-bold text-slate-600 uppercase tracking-wider hidden sm:table-cell">Telefone</th>
                          <th className="px-4 py-3 text-xs font-bold text-slate-600 uppercase tracking-wider text-right">Inativo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {audienceItems.map((i, idx) => (
                          <tr key={`${i.phone}-${idx}`} className="hover:bg-slate-50/50">
                            <td className="px-4 py-3 min-w-[140px]">
                              <div className="font-bold text-slate-900 text-sm truncate">{i.name || 'Sem Nome'}</div>
                              <div className="text-xs font-mono text-slate-500 mt-0.5 sm:hidden">{i.phone}</div>
                              {i.lastAt && <div className="text-[10px] text-slate-400 mt-0.5">Último: {new Date(i.lastAt).toLocaleDateString()}</div>}
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-600 text-xs hidden sm:table-cell">{i.phone}</td>
                            <td className="px-4 py-3 text-right">
                              <span className="inline-flex items-center justify-center px-2 py-1 rounded bg-rose-50 text-rose-700 text-xs font-bold">
                                {i.daysInactive}d
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {audienceItems.length > 0 && (
                <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
                  <div className="text-xs font-medium text-slate-500 w-full text-center sm:text-left">
                    Mostrando <span className="font-bold text-slate-700">{audienceItems.length}</span> de <span className="font-bold text-slate-700">{audienceTotal}</span>
                  </div>
                  <button
                    type="button"
                    disabled={audienceLoading || audienceItems.length >= audienceTotal}
                    onClick={() => void loadAudience({ reset: false })}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] px-6 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-all"
                  >
                    {audienceLoading ? 'Buscando…' : audienceItems.length >= audienceTotal ? 'Fim da lista' : 'Carregar Mais'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
