import { useState, useMemo } from 'react';
import { toast } from 'sonner';
import { apiCall } from '@/utils/api';
import { appLogger } from '@/utils/logger';
import { T } from '@/agenda/profile/terms';
import { Filter, Send } from 'lucide-react';
import { CAMPAIGN_TEMPLATES, InputLabel, inputClasses } from './MarketingPage.shared';
import { MarketingCampaign } from './MarketingPage.types';

export function CampaignSend() {
  const [template, setTemplate] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [rewardType, setRewardType] = useState<'percentual' | 'fixo'>('percentual');
  const [rewardValue, setRewardValue] = useState<number>(10);
  const [audience, setAudience] = useState<'todos' | 'inativos' | 'servico' | 'profissional'>('todos');
  const [audienceExtra, setAudienceExtra] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedTemplate = useMemo(() => CAMPAIGN_TEMPLATES.find((t) => t.value === template), [template]);

  const renderedMessagePreview = useMemo(() => {
    const expiry = String(expiryDate || '').trim() || 'em breve';
    const recompensa = rewardType === 'fixo' ? `R$ ${Number(rewardValue || 0).toFixed(2)}` : `${Math.max(0, Math.round(Number(rewardValue || 0)))}%`;

    let out = String(message || '');
    out = out.split('{expiry}').join(expiry);
    out = out.split('{recompensa}').join(recompensa);
    return out;
  }, [message, expiryDate, rewardType, rewardValue]);

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(
        'agenda-marketing-custom-draft',
        JSON.stringify({ template, title, message, expiryDate, rewardType, rewardValue, audience, audienceExtra, savedAt: new Date().toISOString() })
      );
      toast.success('Rascunho salvo');
    } catch {
      toast.error('Falha ao salvar rascunho');
    }
  };

  const handleSendCampaign = async () => {
    const name = String(title || '').trim();
    const msg = String(renderedMessagePreview || '').trim();
    if (!name) return toast.error('Informe o título da campanha.');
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
          filters: {
            kind: 'agenda_custom',
            audience,
            audienceExtra: String(audienceExtra || '').trim() || null,
            rewardType,
            rewardValue,
            expiryDate: String(expiryDate || '').trim() || null,
          },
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
      toast.error(String(e?.message || 'Falha ao disparar campanha'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="w-full">
      <div className="p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-8 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 w-full">
          {/* Lado Esquerdo */}
          <div className="space-y-4 sm:space-y-6 w-full">
            <div className="w-full">
              <InputLabel>Template Rápido</InputLabel>
              <select
                value={template}
                onChange={(e) => {
                  const nextTemplate = e.target.value;
                  setTemplate(nextTemplate);
                  const next = CAMPAIGN_TEMPLATES.find((t) => t.value === nextTemplate);
                  setTitle(next?.label?.replace('...', '') ?? '');
                  setMessage(next?.message ?? '');
                }}
                className={`${inputClasses} pr-10`}
              >
                {CAMPAIGN_TEMPLATES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            <div className="w-full">
              <InputLabel>Título da Campanha (Interno)</InputLabel>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Promo Mês das Mães" className={inputClasses} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 w-full">
              <div className="w-full">
                <InputLabel>Validade Cupom</InputLabel>
                <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className={inputClasses} />
              </div>
              <div className="w-full">
                <InputLabel>Desconto</InputLabel>
                <div className="flex gap-2 w-full">
                  <select
                    value={rewardType}
                    onChange={(e) => setRewardType(e.target.value as 'percentual' | 'fixo')}
                    className={`${inputClasses} w-20 sm:w-1/3 p-0 px-2 text-center flex-shrink-0`}
                  >
                    <option value="percentual">%</option>
                    <option value="fixo">R$</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={rewardValue}
                    onChange={(e) => setRewardValue(Number(e.target.value))}
                    className={`${inputClasses} flex-1`}
                    inputMode="numeric"
                  />
                </div>
              </div>
            </div>

            <div className="w-full bg-slate-50 p-4 rounded-xl border border-slate-100">
              <InputLabel>Segmentação (Para quem enviar?)</InputLabel>
              <div className="space-y-3 mt-1">
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as typeof audience)}
                  className={`${inputClasses} bg-white pr-10`}
                >
                  <option value="todos">Toda a base (Todos os clientes)</option>
                  <option value="inativos">Clientes Inativos</option>
                  <option value="servico">Fizeram Serviço Específico</option>
                  <option value="profissional">Atendidos por {T.professional}</option>
                </select>
                
                {audience !== 'todos' && audience !== 'inativos' && (
                  <input
                    value={audienceExtra}
                    onChange={(e) => setAudienceExtra(e.target.value)}
                    placeholder={audience === 'servico' ? 'Nome ou ID do serviço' : `Nome do ${T.professionalLower}`}
                    className={`${inputClasses} bg-white`}
                  />
                )}
                
                <div className="text-xs font-medium text-slate-500 bg-white/50 p-2 rounded-lg flex items-start gap-2">
                   <Filter className="h-4 w-4 shrink-0 mt-0.5 text-slate-400" />
                   <span>
                     {audience === 'todos' && 'O disparo será feito para todos os contatos válidos da agenda.'}
                     {audience === 'inativos' && 'O disparo usa a regra de inatividade padrão do sistema.'}
                     {audience === 'servico' && 'Filtra clientes que já realizaram o serviço informado.'}
                     {audience === 'profissional' && `Filtra clientes já atendidos pelo ${T.professionalLower} informado.`}
                   </span>
                </div>
              </div>
            </div>
          </div>

          {/* Lado Direito */}
          <div className="w-full flex flex-col">
            <InputLabel>Mensagem (WhatsApp)</InputLabel>
            <div className="relative flex-1 flex flex-col">
              <textarea
                rows={10}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={selectedTemplate?.message || 'Digite sua mensagem atrativa aqui...'}
                className={`${inputClasses} resize-none font-sans leading-relaxed flex-1 w-full p-4`}
              />
              <div className="absolute bottom-3 right-3 text-[10px] font-bold text-slate-400 bg-white/80 backdrop-blur px-2 py-1 rounded">
                {message.length} chars
              </div>
            </div>
            
            <div className="mt-4 p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-indigo-800 mb-2">Variáveis Dinâmicas:</span>
              <div className="flex flex-wrap gap-2">
                <code className="text-[10px] sm:text-xs bg-white px-2 py-1 border border-indigo-200 rounded text-indigo-600 font-bold select-all cursor-pointer hover:bg-indigo-50">{"{discount}"}</code>
                <code className="text-[10px] sm:text-xs bg-white px-2 py-1 border border-indigo-200 rounded text-indigo-600 font-bold select-all cursor-pointer hover:bg-indigo-50">{"{expiry}"}</code>
                <code className="text-[10px] sm:text-xs bg-white px-2 py-1 border border-indigo-200 rounded text-indigo-600 font-bold select-all cursor-pointer hover:bg-indigo-50">{"{recompensa}"}</code>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-slate-50 px-4 sm:px-6 py-4 md:px-8 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-end gap-3 w-full">
        <button
          type="button"
          onClick={handleSaveDraft}
          disabled={saving}
          className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-600 hover:bg-slate-50 transition-all active:scale-95"
        >
          Salvar Rascunho
        </button>
        <button
          type="submit"
          disabled={saving}
          onClick={(e) => {
            e.preventDefault();
            void handleSendCampaign();
          }}
          className="w-full sm:w-auto min-h-[44px] px-8 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 shadow-md shadow-indigo-200 transition-all active:scale-95 flex items-center justify-center gap-2"
        >
          <Send className="h-4 w-4 shrink-0" />
          {saving ? 'Enviando…' : 'Disparar'}
        </button>
      </div>
    </form>
  );
}
