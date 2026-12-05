import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Star } from 'lucide-react';

import { buildTotemPath } from '@/totem/base/utils/totemPaths';
import { useTotemRuntime } from '@/totem/base/contexts/TotemRuntimeContext';
import { CartorioLayout, normalizeMediaUrl } from '@/totem/ui/CartorioLayout';
import { createAgendaReview, lookupAgendaAttendanceForReviewToday, type AgendaTodayAttendanceReviewLookupResponse } from '@/totem/agenda/api';
import { normalizeAgendaModules } from '@/totem/agenda/utils/agendaModules';
import { isValidPhone, normalizePhone } from './ReviewScreen.isValidPhone';
import { useBase } from './ReviewScreen.shared';

export function AgendaReviewScreen() {
  const navigate = useNavigate();
  const base = useBase();
  const { totemConfig, totemSlug } = useTotemRuntime();

  const agendaSettings = (totemConfig as any)?.settings?.agenda || {};
  const reviewSettings = (agendaSettings as any)?.review || {};
  const modules = normalizeAgendaModules(agendaSettings?.modules);
  const menuSettings = (totemConfig as any)?.settings?.menuScreen || {};
  const pageDefaults = (totemConfig as any)?.settings?.pageDefaults || {};

  useEffect(() => {
    if (!modules.review) navigate(buildTotemPath(base, 'agenda'), { replace: true });
  }, [base, modules.review, navigate]);

  const title = String(agendaSettings.reviewTitle || 'Avaliação');
  const subtitle = String(agendaSettings.reviewSubtitle || 'Como foi seu atendimento?');

  const homeLayout = String(
    agendaSettings.homeLayout || agendaSettings.layout || (pageDefaults as any)?.agendaHomeLayout || ''
  )
    .trim()
    .toLowerCase();

  const backgroundColor = String(
    agendaSettings.backgroundColor || menuSettings.backgroundColor || pageDefaults.backgroundColor || '#005da9'
  );
  const backgroundImage = normalizeMediaUrl(
    agendaSettings.backgroundImage || menuSettings.backgroundImage || pageDefaults.backgroundImage
  );
  const logoUrl = normalizeMediaUrl(agendaSettings.logoUrl || menuSettings.logoUrl || pageDefaults.logoUrl || (totemConfig as any)?.logo);

  const [phone, setPhone] = useState('');
  const [lookup, setLookup] = useState<Extract<AgendaTodayAttendanceReviewLookupResponse, { found: true }>['attendance'] | null>(null);

  type Step = 'phone' | 'review' | 'done';
  const [step, setStep] = useState<Step>('phone');

  const [rating, setRating] = useState<number>(0);
  const [comment, setComment] = useState('');

  type CustomQType = 'nps_0_10' | 'text';
  type CustomQ = {
    id: string;
    type: CustomQType;
    prompt: string;
    required: boolean;
    conditional?: { enabled?: boolean; lte: number; followUpPrompt: string };
  };

  const customQuestionsBase = useMemo<CustomQ[]>(() => {
    const raw: any[] = Array.isArray(reviewSettings?.customQuestions) ? reviewSettings.customQuestions : [];
    const out: CustomQ[] = [];
    for (const it of raw) {
      const obj = (it ?? {}) as any;
      const id = String(obj.id || '').trim();
      const type = String(obj.type || '').trim() === 'text' ? 'text' : 'nps_0_10';
      const prompt = String(obj.prompt || '').trim();
      if (!id || !prompt) continue;
      const required = obj.required === undefined ? true : Boolean(obj.required);
      const condRaw = obj.conditional && typeof obj.conditional === 'object' ? obj.conditional : null;
      const enabledRaw = condRaw?.enabled;
      const enabled = typeof enabledRaw === 'boolean' ? enabledRaw : undefined;
      const follow = String(condRaw?.followUpPrompt || '').trim();
      const lteNum = typeof condRaw?.lte === 'number' && Number.isFinite(condRaw.lte) ? Math.floor(condRaw.lte) : 6;
      const conditional =
        type === 'nps_0_10' && follow
          ? { enabled, lte: Math.max(0, Math.min(10, lteNum)), followUpPrompt: follow }
          : undefined;
      out.push({ id, type, prompt, required, conditional });
    }
    return out;
  }, [reviewSettings?.customQuestions]);

  type Answer = {
    questionId: string;
    type: CustomQType;
    prompt: string;
    valueNumber?: number | null;
    valueText?: string | null;
  };

  const [qIndex, setQIndex] = useState(0);
  const [qQueue, setQQueue] = useState<CustomQ[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [draftText, setDraftText] = useState('');
  const [draftNps, setDraftNps] = useState<number | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ reviewId: string; redirected?: boolean } | null>(null);

  const onBack = () => navigate(buildTotemPath(base, 'agenda'));

  const onLookup = async () => {
    setError(null);
    setLookup(null);

    if (!totemSlug) {
      setError('Totem inválido');
      return;
    }

    const normalizedPhone = normalizePhone(phone);
    if (!isValidPhone(normalizedPhone)) {
      setError('Informe um telefone válido.');
      return;
    }

    setSubmitting(true);
    try {
      const resp = await lookupAgendaAttendanceForReviewToday({ slug: totemSlug, phone: normalizedPhone });
      if (resp.success && resp.found) {
        setPhone(normalizedPhone);
        setLookup(resp.attendance);
        setStep('review');

        // Init custom flow state (if configured)
        if (customQuestionsBase.length) {
          setQQueue(customQuestionsBase);
          setQIndex(0);
          setAnswers([]);
          setDraftText('');
          setDraftNps(null);
        }
        return;
      }
      setError('Não encontramos um atendimento para hoje com este número.');
    } catch (e: any) {
      setError(String(e?.message || 'Falha ao localizar atendimento'));
    } finally {
      setSubmitting(false);
    }
  };

  const overallRatingFromAnswers = (list: Answer[]): number => {
    const firstNps = list.find((a) => a.type === 'nps_0_10' && typeof a.valueNumber === 'number') || null;
    if (!firstNps) return 5;
    const n = Number(firstNps.valueNumber);
    if (!Number.isFinite(n)) return 5;
    if (n >= 9) return 5;
    if (n >= 7) return 4;
    if (n >= 5) return 3;
    if (n >= 3) return 2;
    return 1;
  };

  const onNextCustom = () => {
    setError(null);
    const current = qQueue[qIndex] || null;
    if (!current) return;

    if (current.type === 'nps_0_10') {
      if (current.required && (draftNps == null || !Number.isFinite(draftNps))) {
        setError('Selecione uma nota de 0 a 10.');
        return;
      }
      const value = draftNps == null ? null : Math.max(0, Math.min(10, Math.floor(Number(draftNps))));

      const nextAnswers = [
        ...answers,
        {
          questionId: current.id,
          type: 'nps_0_10' as const,
          prompt: current.prompt,
          valueNumber: value,
          valueText: null,
        },
      ];
      setAnswers(nextAnswers);

      // Conditional insert
      const conditionalEnabled = current.conditional?.enabled ?? true;
      if (
        current.conditional &&
        conditionalEnabled &&
        typeof value === 'number' &&
        value <= current.conditional.lte &&
        current.conditional.followUpPrompt
      ) {
        const followId = `${current.id}__followup`;
        const alreadyExists = qQueue.some((q) => q.id === followId);
        if (!alreadyExists) {
          const followQ: CustomQ = {
            id: followId,
            type: 'text',
            prompt: current.conditional.followUpPrompt,
            required: true,
          };
          const nextQueue = [...qQueue.slice(0, qIndex + 1), followQ, ...qQueue.slice(qIndex + 1)];
          setQQueue(nextQueue);
        }
      }

      setDraftNps(null);
      setDraftText('');
      setQIndex((i) => i + 1);
      return;
    }

    // text
    const text = String(draftText || '').trim();
    if (current.required && !text) {
      setError('Digite sua resposta.');
      return;
    }

    setAnswers((prev) => [
      ...prev,
      {
        questionId: current.id,
        type: 'text',
        prompt: current.prompt,
        valueNumber: null,
        valueText: text || null,
      },
    ]);
    setDraftText('');
    setDraftNps(null);
    setQIndex((i) => i + 1);
  };

  const onSubmit = async () => {
    setError(null);

    if (!totemSlug) {
      setError('Totem inválido');
      return;
    }

    const normalizedPhone = normalizePhone(phone);
    if (!isValidPhone(normalizedPhone)) {
      setError('Informe um telefone válido.');
      return;
    }

    if (!lookup) {
      setError('Atendimento não carregado');
      return;
    }

    const usingCustom = customQuestionsBase.length > 0;

    // Fluxo antigo
    if (!usingCustom) {
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        setError('Selecione uma nota de 1 a 5.');
        return;
      }
    } else {
      // custom: precisa ter completado todas as perguntas
      if (qIndex < qQueue.length) {
        setError('Finalize as perguntas antes de enviar.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const usingCustom = customQuestionsBase.length > 0;
      const derivedRating = usingCustom ? overallRatingFromAnswers(answers) : rating;
      const derivedComment = usingCustom ? (answers.find((a) => a.type === 'text' && a.valueText)?.valueText || '') : comment;

      const res = await createAgendaReview({
        slug: totemSlug,
        phone: normalizedPhone,
        rating: derivedRating,
        comment: String(derivedComment || '').trim() || undefined,
        answers: usingCustom ? answers : undefined,
        attendanceId: lookup.id,
        bookingId: lookup.bookingId,
        professionalKey: lookup.professionalKey || undefined,
        serviceKey: lookup.services?.[0]?.serviceKey || undefined,
        serviceKeys: Array.isArray(lookup.services) ? lookup.services.map((s) => s.serviceKey) : undefined,
      });

      const shouldRedirect = rating >= 4 && !!res.googleReviewUrl;
      setSuccess({ reviewId: res.reviewId, redirected: shouldRedirect });
      setStep('done');

      if (shouldRedirect && res.googleReviewUrl) {
        window.location.assign(res.googleReviewUrl);
      }
    } catch (e: any) {
      setError(String(e?.message || 'Falha ao enviar avaliação'));
    } finally {
      setSubmitting(false);
    }
  };

  if (homeLayout === 'estetica') {
    const bgImg = normalizeMediaUrl(backgroundImage);
    const hasBg = !!bgImg;

    return (
      <div
        className="h-screen w-screen relative overflow-hidden flex items-center justify-center p-8"
        style={{
          backgroundColor: backgroundColor || '#f5efeb',
          ...(hasBg
            ? {
                backgroundImage: `url(${bgImg})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : null),
        }}
      >
        {logoUrl && (
          <img src={logoUrl} alt="Logo" className="absolute top-6 left-6 h-12 w-auto max-w-[120px] object-contain opacity-90" />
        )}

        <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center">
          {step === 'done' ? (
            <>
              <div className="mb-8 text-[#88b88c]">
                <Star className="h-20 w-20 mx-auto" strokeWidth={1} fill="currentColor" />
              </div>
              <h2 className="text-[#8B7355] text-2xl font-light mb-4">Obrigado!</h2>
              <p className="text-[#b5a09a] mb-8">Sua avaliação foi registrada.</p>
              <button
                type="button"
                onClick={() => navigate(buildTotemPath(base, 'agenda'))}
                className="py-3 px-10 rounded-full bg-[#d4b5ad]/80 hover:bg-[#d4b5ad]
                           text-white transition-all duration-300 shadow-lg hover:shadow-xl"
              >
                Voltar
              </button>
            </>
          ) : (
            <>
              <div className="mb-10 text-[#b5a09a]/60">
                <Star className="h-16 w-16 mx-auto" strokeWidth={1} />
              </div>

              <header className="mb-8">
                <h1 className="text-[#b5a09a] text-3xl md:text-4xl font-light mb-4">{title}</h1>
                <p className="text-[#b5a09a]/70 text-sm">{subtitle}</p>
              </header>

              <div className="w-full p-8 rounded-3xl bg-white/50 backdrop-blur-sm border border-white/70 shadow-xl">
                {step === 'phone' ? (
                  <div className="space-y-6">
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      inputMode="tel"
                      placeholder="(DDD) 9XXXX-XXXX"
                      className="w-full px-6 py-4 rounded-2xl bg-white/60 border border-[#d4b5ad]/30
                                 text-[#8B7355] placeholder:text-[#b5a09a]/50 text-center
                                 outline-none focus:border-[#b5a09a]/50 focus:ring-2 focus:ring-[#b5a09a]/20"
                    />

                    {error && <p className="text-[#c97064] text-sm">{error}</p>}

                    <button
                      type="button"
                      onClick={onLookup}
                      disabled={submitting}
                      className="w-full py-4 px-8 rounded-full bg-[#d4b5ad]/80 hover:bg-[#d4b5ad]
                                 text-white font-light tracking-wide transition-all duration-300
                                 disabled:opacity-50 disabled:cursor-not-allowed
                                 shadow-lg hover:shadow-xl"
                    >
                      {submitting ? 'Buscando...' : 'Continuar'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6 text-left">
                    {lookup && (
                      <div className="text-[#8B7355] text-sm pb-4 border-b border-[#d4b5ad]/20">
                        <p className="font-semibold">{lookup.customerName || 'Cliente'}</p>
                        {lookup.services && lookup.services.length > 0 && (
                          <p className="text-[#b5a09a] mt-1">{lookup.services.map((s) => s.name).join(', ')}</p>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="text-[#8B7355] text-sm font-medium block mb-3">Sua nota</label>
                      <div className="flex justify-center gap-2">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setRating(n)}
                            className="transition-all duration-200"
                          >
                            <Star
                              className={`h-10 w-10 ${
                                rating >= n ? 'text-[#d4b5ad] fill-[#d4b5ad]' : 'text-[#d4b5ad]/30'
                              }`}
                              strokeWidth={1.5}
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-[#8B7355] text-sm font-medium block mb-2">Comentário (opcional)</label>
                      <textarea
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Deixe seu feedback..."
                        rows={4}
                        className="w-full px-4 py-3 rounded-2xl bg-white/60 border border-[#d4b5ad]/30
                                   text-[#8B7355] placeholder:text-[#b5a09a]/50
                                   outline-none focus:border-[#b5a09a]/50 focus:ring-2 focus:ring-[#b5a09a]/20"
                      />
                    </div>

                    {error && <p className="text-[#c97064] text-sm">{error}</p>}

                    <button
                      type="button"
                      onClick={onSubmit}
                      disabled={submitting}
                      className="w-full py-4 px-8 rounded-full bg-[#d4b5ad]/80 hover:bg-[#d4b5ad]
                                 text-white font-light tracking-wide transition-all duration-300
                                 disabled:opacity-50 disabled:cursor-not-allowed
                                 shadow-lg hover:shadow-xl"
                    >
                      {submitting ? 'Enviando...' : 'Enviar avaliação'}
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onBack}
                className="mt-8 text-[#b5a09a] hover:text-[#8B7355] text-sm transition-colors"
              >
                ← Voltar
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <CartorioLayout title={title} subtitle={subtitle} backgroundColor={backgroundColor} backgroundImage={backgroundImage} logoUrl={logoUrl} onBack={onBack}>
      <div className="h-full w-full flex items-center justify-center">
        <div className="w-full max-w-3xl rounded-3xl border border-white/20 bg-white/10 backdrop-blur-sm p-8 text-white">
          {success ? (
            <div className="text-center">
              <div className="text-3xl font-bold">Obrigado!</div>
              <div className="mt-3 text-white/85">Sua avaliação foi registrada.</div>
              <div className="mt-8">
                <button
                  type="button"
                  onClick={() => navigate(buildTotemPath(base, 'agenda'))}
                  className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 px-10 py-4 text-lg font-semibold"
                >
                  Voltar
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {step === 'phone' ? (
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-semibold text-white/90">WhatsApp *</label>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      inputMode="tel"
                      className="mt-2 w-full rounded-2xl bg-white/15 border border-white/20 px-5 py-4 text-lg text-white placeholder:text-white/50 outline-none focus:ring-2 focus:ring-white/30"
                      placeholder="(DDD) 99999-9999"
                    />
                    <div className="mt-3 text-white/80 text-sm">Informe seu WhatsApp para localizar seu atendimento de hoje.</div>
                  </div>

                  {error ? <div className="text-red-200 font-semibold">{error}</div> : null}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={onLookup}
                      disabled={submitting}
                      className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 disabled:opacity-60 px-10 py-4 text-lg font-semibold"
                    >
                      {submitting ? 'Buscando...' : 'Continuar'}
                    </button>
                  </div>
                </div>
              ) : customQuestionsBase.length ? (
                <>
                  <div className="rounded-2xl border border-white/20 bg-white/10 px-5 py-4">
                    <div className="text-sm text-white/75">Atendimento</div>
                    <div className="mt-1 text-lg font-semibold">
                      {lookup?.customerName ? lookup.customerName : 'Cliente'}
                      {lookup?.professionalName ? ` • ${lookup.professionalName}` : ''}
                    </div>
                    {lookup?.services?.length ? (
                      <div className="mt-2 text-white/85 text-sm">
                        {lookup.services.map((s) => s.name).join(' • ')}
                      </div>
                    ) : null}
                    {lookup && lookup.totalToday > 1 ? (
                      <div className="mt-2 text-xs text-white/70">
                        Encontramos {lookup.totalToday} atendimentos hoje. Mostrando o mais próximo do horário atual.
                      </div>
                    ) : null}
                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setStep('phone');
                          setLookup(null);
                          setRating(0);
                          setComment('');
                          setError(null);
                        }}
                        className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 px-5 py-3 text-sm font-semibold"
                      >
                        Trocar número
                      </button>
                    </div>
                  </div>

                  {qQueue[qIndex] ? (
                    <div className="rounded-2xl border border-white/20 bg-white/10 px-5 py-5">
                      <div className="text-xs text-white/70">
                        Pergunta {Math.min(qIndex + 1, qQueue.length)} de {qQueue.length}
                      </div>
                      <div className="mt-2 text-lg font-semibold">{qQueue[qIndex].prompt}</div>

                      {qQueue[qIndex].type === 'nps_0_10' ? (
                        <div className="mt-4">
                          <div className="grid grid-cols-6 gap-2">
                            {Array.from({ length: 11 }).map((_, idx) => {
                              const n = idx;
                              const selected = draftNps === n;
                              return (
                                <button
                                  key={n}
                                  type="button"
                                  onClick={() => setDraftNps(n)}
                                  className={`rounded-xl border px-0 py-3 text-base font-bold transition ${
                                    selected ? 'border-white/40 bg-white/25' : 'border-white/20 bg-white/10 hover:bg-white/15'
                                  }`}
                                >
                                  {n}
                                </button>
                              );
                            })}
                          </div>
                          <div className="mt-3 text-xs text-white/70">0 = nada provável • 10 = muito provável</div>
                        </div>
                      ) : (
                        <div className="mt-4">
                          <textarea
                            value={draftText}
                            onChange={(e) => setDraftText(e.target.value)}
                            rows={3}
                            className="w-full rounded-2xl bg-white/15 border border-white/20 px-5 py-4 text-lg text-white placeholder:text-white/50 outline-none focus:ring-2 focus:ring-white/30"
                            placeholder="Digite sua resposta..."
                          />
                        </div>
                      )}

                      <div className="mt-5 flex justify-end">
                        <button
                          type="button"
                          onClick={onNextCustom}
                          className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 px-10 py-4 text-lg font-semibold"
                        >
                          {qIndex + 1 >= qQueue.length ? 'Finalizar' : 'Próxima'}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  <div className="rounded-2xl border border-white/20 bg-white/10 px-5 py-4">
                    <div className="text-sm text-white/75">Atendimento</div>
                    <div className="mt-1 text-lg font-semibold">
                      {lookup?.customerName ? lookup.customerName : 'Cliente'}
                      {lookup?.professionalName ? ` • ${lookup.professionalName}` : ''}
                    </div>
                    {lookup?.services?.length ? (
                      <div className="mt-2 text-white/85 text-sm">{lookup.services.map((s) => s.name).join(' • ')}</div>
                    ) : null}
                    {lookup && lookup.totalToday > 1 ? (
                      <div className="mt-2 text-xs text-white/70">
                        Encontramos {lookup.totalToday} atendimentos hoje. Mostrando o mais próximo do horário atual.
                      </div>
                    ) : null}
                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setStep('phone');
                          setLookup(null);
                          setRating(0);
                          setComment('');
                          setError(null);
                        }}
                        className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 px-5 py-3 text-sm font-semibold"
                      >
                        Trocar número
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-sm font-semibold text-white/90">Nota *</div>
                    <div className="mt-3 grid grid-cols-5 gap-3">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRating(n)}
                          className={`rounded-2xl border px-0 py-4 text-xl font-bold transition ${
                            rating === n ? 'border-white/40 bg-white/25' : 'border-white/20 bg-white/10 hover:bg-white/15'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 text-xs text-white/70">Nota 4 ou 5 pode abrir a avaliação do Google (se configurada).</div>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-white/90">Comentário (opcional)</label>
                    <textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      rows={3}
                      className="mt-2 w-full rounded-2xl bg-white/15 border border-white/20 px-5 py-4 text-lg text-white placeholder:text-white/50 outline-none focus:ring-2 focus:ring-white/30"
                      placeholder="Deixe um comentário..."
                    />
                  </div>
                </>
              )}

              {error ? <div className="text-red-200 font-semibold">{error}</div> : null}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onSubmit}
                  disabled={submitting || step !== 'review' || (customQuestionsBase.length ? qIndex < qQueue.length : false)}
                  className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 disabled:opacity-60 px-10 py-4 text-lg font-semibold"
                >
                  {submitting ? 'Enviando...' : 'Enviar'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </CartorioLayout>
  );
}
