import { useEffect, useMemo, useState } from 'react';
import { X, ImagePlus, Check, ChevronLeft, MessageCircle } from 'lucide-react';
import { createPublicQuoteRequest, type PublicAgendaService } from '@/services/publicAgenda';

const BODY_PARTS = ['Braço', 'Antebraço', 'Mão', 'Perna', 'Costas', 'Peito', 'Costela', 'Pescoço'];
const MAX_IMAGES = 5;
const MAX_BYTES = 8 * 1024 * 1024;
const STEPS = ['Ideia', 'Referências', 'Tamanho e local', 'Contato'] as const;

type Props = {
  companyId: string;
  service: PublicAgendaService | null;
  onClose: () => void;
  defaultName?: string;
  defaultPhone?: string;
};

/** Tatuagem com preço pelo desenho: ideia → fotos → tamanho e local → WhatsApp. O orçamento chega no WhatsApp. */
export function QuoteRequestModal({ companyId, service, onClose, defaultName, defaultPhone }: Props) {
  const [step, setStep] = useState(0);
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [sizeCm, setSizeCm] = useState('');
  const [bodyPart, setBodyPart] = useState('');
  const [firstTattoo, setFirstTattoo] = useState<'sim' | 'nao' | ''>('');
  const [name, setName] = useState(defaultName || '');
  const [phone, setPhone] = useState(defaultPhone || '');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  if (!service) return null;

  const phoneDigits = phone.replace(/\D/g, '');
  const canNext = [
    description.trim().length >= 5,
    true,
    Number(sizeCm) >= 1 && Number(sizeCm) <= 200 && bodyPart.trim().length >= 2,
    name.trim().length >= 2 && /^(55)?\d{10,11}$/.test(phoneDigits),
  ][step];

  const addFiles = (list: FileList | null) => {
    setError('');
    const picked = Array.from(list || []);
    const ok = picked.filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type) && f.size <= MAX_BYTES);
    if (ok.length < picked.length) setError('Use imagens JPG, PNG ou WebP de até 8 MB.');
    setFiles((prev) => [...prev, ...ok].slice(0, MAX_IMAGES));
  };

  const submit = async () => {
    setSending(true);
    setError('');
    try {
      const form = new FormData();
      form.append('name', name.trim());
      form.append('phone', phoneDigits);
      form.append('description', description.trim());
      form.append('sizeCm', String(Number(sizeCm)));
      form.append('bodyPart', bodyPart.trim());
      if (firstTattoo) form.append('firstTattoo', firstTattoo);
      form.append('serviceName', service.name);
      files.forEach((f) => form.append('images', f));
      await createPublicQuoteRequest(companyId, form);
      setDone(true);
    } catch (err: any) {
      setError(String(err?.message || 'Não foi possível enviar o pedido. Tente de novo.'));
    } finally {
      setSending(false);
    }
  };

  const input = 'w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-300';
  const chip = (active: boolean) => `px-4 py-2 rounded-full text-sm font-bold border transition-colors ${active ? 'bg-rose-500 text-white border-rose-500' : 'bg-white text-slate-600 border-slate-200 hover:border-rose-300'}`;

  return (
    <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="quote-title">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-t-[2rem] sm:rounded-[2rem] shadow-xl">
        <div className="sticky top-0 bg-white/95 backdrop-blur border-b border-slate-100 px-5 py-4 flex items-center gap-3">
          {step > 0 && !done ? (
            <button type="button" onClick={() => setStep(step - 1)} aria-label="Voltar" className="w-10 h-10 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-50">
              <ChevronLeft size={20} />
            </button>
          ) : null}
          <div className="flex-1 min-w-0">
            <h2 id="quote-title" className="text-lg font-black text-slate-900 truncate">Orçamento: {service.name}</h2>
            {!done ? <p className="text-xs font-bold text-slate-400">Passo {step + 1} de {STEPS.length} · {STEPS[step]}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="w-10 h-10 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-50">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {done ? (
            <div className="text-center py-6 space-y-4">
              <div className="w-16 h-16 mx-auto rounded-full bg-rose-50 text-rose-500 flex items-center justify-center"><Check size={32} strokeWidth={3} /></div>
              <h3 className="text-xl font-black text-slate-900">Pedido enviado!</h3>
              <p className="text-slate-600">O tatuador vai avaliar sua ideia. Você recebe o orçamento no WhatsApp e, se topar, paga o sinal e escolhe o horário por lá.</p>
              <button type="button" onClick={onClose} className="w-full h-12 rounded-full bg-rose-500 text-white font-bold">Fechar</button>
            </div>
          ) : (
            <>
              {step === 0 ? (
                <label className="block space-y-2">
                  <span className="text-sm font-bold text-slate-900">Qual é a sua ideia?</span>
                  <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={5} maxLength={1000} className={input} placeholder="Ex.: uma rosa fineline com folhas, traço fino, sem cor" />
                </label>
              ) : null}

              {step === 1 ? (
                <div className="space-y-3">
                  <p className="text-sm font-bold text-slate-900">Tem fotos de referência? <span className="font-medium text-slate-400">(opcional, até {MAX_IMAGES})</span></p>
                  <div className="grid grid-cols-3 gap-3">
                    {previews.map((src, i) => (
                      <div key={src} className="relative aspect-square rounded-2xl overflow-hidden bg-slate-100">
                        <img src={src} alt={`Referência ${i + 1}`} className="w-full h-full object-cover" />
                        <button type="button" aria-label={`Remover referência ${i + 1}`} onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute top-1 right-1 w-7 h-7 rounded-full bg-white/90 flex items-center justify-center text-slate-600">
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                    {files.length < MAX_IMAGES ? (
                      <label className="aspect-square rounded-2xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center gap-1 text-slate-400 cursor-pointer hover:border-rose-300 hover:text-rose-500">
                        <ImagePlus size={24} />
                        <span className="text-xs font-bold">Adicionar</span>
                        <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
                      </label>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {step === 2 ? (
                <div className="space-y-4">
                  <label className="block space-y-2">
                    <span className="text-sm font-bold text-slate-900">Tamanho aproximado (cm)</span>
                    <input type="number" inputMode="numeric" min={1} max={200} value={sizeCm} onChange={(e) => setSizeCm(e.target.value)} className={input} placeholder="Ex.: 10" />
                  </label>
                  <div className="space-y-2">
                    <span className="text-sm font-bold text-slate-900">Local do corpo</span>
                    <div className="flex flex-wrap gap-2">
                      {BODY_PARTS.map((p) => (
                        <button key={p} type="button" onClick={() => setBodyPart(p)} className={chip(bodyPart === p)}>{p}</button>
                      ))}
                    </div>
                    <input value={bodyPart} onChange={(e) => setBodyPart(e.target.value)} maxLength={80} className={input} placeholder="Ou escreva o local" aria-label="Local do corpo" />
                  </div>
                  <div className="space-y-2">
                    <span className="text-sm font-bold text-slate-900">É sua primeira tatuagem?</span>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setFirstTattoo('sim')} className={chip(firstTattoo === 'sim')}>Sim</button>
                      <button type="button" onClick={() => setFirstTattoo('nao')} className={chip(firstTattoo === 'nao')}>Não</button>
                    </div>
                  </div>
                </div>
              ) : null}

              {step === 3 ? (
                <div className="space-y-4">
                  <label className="block space-y-2">
                    <span className="text-sm font-bold text-slate-900">Seu nome</span>
                    <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" className={input} />
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-bold text-slate-900">Seu WhatsApp</span>
                    <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" className={input} placeholder="(85) 99999-9999" />
                  </label>
                  <p className="text-xs text-slate-500 flex items-start gap-2"><MessageCircle size={16} className="shrink-0 text-rose-400" /> O orçamento, o sinal e a escolha do horário acontecem pelo WhatsApp.</p>
                </div>
              ) : null}

              {error ? <p role="alert" className="text-sm font-bold text-red-600">{error}</p> : null}

              <button
                type="button"
                disabled={!canNext || sending}
                onClick={() => (step < STEPS.length - 1 ? setStep(step + 1) : void submit())}
                className="w-full h-14 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-bold text-lg disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {step < STEPS.length - 1 ? (step === 1 && files.length === 0 ? 'Pular' : 'Continuar') : sending ? 'Enviando…' : 'Pedir orçamento'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
