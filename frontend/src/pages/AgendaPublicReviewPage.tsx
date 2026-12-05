import { useEffect, useMemo, useState } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { Star } from 'lucide-react';
import {
  submitAgendaPublicReview,
  fetchAgendaCampaignConfig,
  fetchAgendaBookingContext,
  fetchAgendaInviteStatus,
  type AgendaPublicCampaignConfig,
  type AgendaPublicBookingContext,
  type AgendaPublicInviteStatus,
} from '@/agenda/api/publicReview';

export function AgendaPublicReviewPage() {
  const { companyId = '' } = useParams();
  const location = useLocation();

  useEffect(() => {
    const root = typeof document !== 'undefined' ? document.getElementById('root') : null;

    const previous = {
      bodyOverflow: document.body.style.overflow,
      htmlOverflow: document.documentElement.style.overflow,
      rootOverflow: root?.style.overflow ?? '',
      bodyHeight: document.body.style.height,
      htmlHeight: document.documentElement.style.height,
      rootHeight: root?.style.height ?? '',
      bodyMinHeight: document.body.style.minHeight,
      rootMinHeight: root?.style.minHeight ?? '',
    };

    document.body.style.overflow = 'auto';
    document.documentElement.style.overflow = 'auto';
    document.body.style.height = 'auto';
    document.documentElement.style.height = 'auto';
    document.body.style.minHeight = '100vh';

    if (root) {
      root.style.overflow = 'visible';
      root.style.height = 'auto';
      root.style.minHeight = '100vh';
    }

    return () => {
      document.body.style.overflow = previous.bodyOverflow;
      document.documentElement.style.overflow = previous.htmlOverflow;
      document.body.style.height = previous.bodyHeight;
      document.documentElement.style.height = previous.htmlHeight;
      document.body.style.minHeight = previous.bodyMinHeight;
      if (root) {
        root.style.overflow = previous.rootOverflow;
        root.style.height = previous.rootHeight;
        root.style.minHeight = previous.rootMinHeight;
      }
    };
  }, []);

  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [serviceRating, setServiceRating] = useState<number | null>(null);
  const [professionalRating, setProfessionalRating] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [googleReviewUrl, setGoogleReviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [campaignConfig, setCampaignConfig] = useState<AgendaPublicCampaignConfig | null>(null);
  const [bookingContext, setBookingContext] = useState<AgendaPublicBookingContext | null>(null);
  const [inviteStatus, setInviteStatus] = useState<AgendaPublicInviteStatus | null>(null);

  const { campaignId, bookingId, token } = useMemo(() => {
    try {
      const p = new URLSearchParams(location.search || '');
      return {
        campaignId: String(p.get('campaignId') || '').trim(),
        bookingId: String(p.get('bookingId') || '').trim(),
        token: String(p.get('token') || '').trim(),
      };
    } catch {
      return { campaignId: '', bookingId: '', token: '' };
    }
  }, [location.search]);

  useEffect(() => {
    if (!companyId || !token) {
      setInviteStatus(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const st = await fetchAgendaInviteStatus({ companyId, token });
        if (!cancelled) setInviteStatus(st);
      } catch {
        if (!cancelled) setInviteStatus(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [companyId, token]);

  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;
    (async () => {
      try {
        const cfg = await fetchAgendaCampaignConfig({ companyId, campaignId: campaignId || null, inviteToken: token || null });
        if (!cancelled) setCampaignConfig(cfg);
      } catch {
        if (!cancelled) setCampaignConfig(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [campaignId, companyId]);

  useEffect(() => {
    if (!companyId || !bookingId) {
      setBookingContext(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const ctx = await fetchAgendaBookingContext({ companyId, bookingId, inviteToken: token || null });
        if (!cancelled) setBookingContext(ctx);
      } catch {
        if (!cancelled) setBookingContext(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bookingId, companyId]);

  useEffect(() => {
    if (!submitted) return;
    if (!googleReviewUrl) return;
    const url = String(googleReviewUrl || '').trim();
    if (!url) return;
    const t = window.setTimeout(() => {
      try {
        window.location.assign(url);
      } catch {
      }
    }, 300);
    return () => {
      window.clearTimeout(t);
    };
  }, [googleReviewUrl, submitted]);

  const handleSubmit = async () => {
    if (inviteStatus?.used) {
      setError('Este link já foi respondido.');
      return;
    }
    if (rating === null) {
      setError('Por favor, selecione uma nota');
      return;
    }

    const askService = Boolean(campaignConfig?.askService ?? campaignConfig?.askServiceProfessional);
    const askProfessional = Boolean(campaignConfig?.askProfessional ?? campaignConfig?.askServiceProfessional);

    if (askService && bookingContext?.service && serviceRating === null) {
      setError('Por favor, avalie o serviço');
      return;
    }

    if (askProfessional && bookingContext?.professional && professionalRating === null) {
      setError('Por favor, avalie o profissional');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const replaceAllCompat = (input: string, find: string, replacement: string) => {
        return String(input).split(find).join(replacement);
      };

      const renderTemplate = (template: string, ctx: { service?: string; professional?: string }) => {
        const base = String(template || '').trim();
        if (!base) return '';
        return replaceAllCompat(
          replaceAllCompat(
            replaceAllCompat(base, '{{service}}', ctx.service ?? ''),
            '{{professional}}',
            ctx.professional ?? ''
          ),
          '{{staff}}',
          ctx.professional ?? ''
        );
      };

      const defaultQuestions = {
        main: 'De 1 a 5, qual a probabilidade de você indicar nossa empresa a um amigo?',
        service: 'O que achou do serviço "{{service}}"?',
        professional: 'O que achou do atendimento de "{{professional}}"?',
      };
      const questions = campaignConfig?.questions ?? defaultQuestions;

      const answers: any[] = [];
      const askService = Boolean(campaignConfig?.askService ?? campaignConfig?.askServiceProfessional);
      const askProfessional = Boolean(campaignConfig?.askProfessional ?? campaignConfig?.askServiceProfessional);

      if (askService && serviceRating !== null && bookingContext?.service) {
        answers.push({
          questionId: '__service_rating',
          type: 'emoji_1_5',
          prompt: renderTemplate(questions.service, { service: bookingContext.service.name }),
          valueNumber: serviceRating,
          valueText: null,
        });
      }
      if (askProfessional && professionalRating !== null && bookingContext?.professional) {
        answers.push({
          questionId: '__professional_rating',
          type: 'emoji_1_5',
          prompt: renderTemplate(questions.professional, { professional: bookingContext.professional.name }),
          valueNumber: professionalRating,
          valueText: null,
        });
      }

      const response = await submitAgendaPublicReview({
        companyId,
        campaignId: campaignId || null,
        bookingId: bookingId || null,
        inviteToken: token || null,
        origin: 'agenda_public_link',
        ratingMode: 'emoji_1_5',
        ratingValue: rating,
        comment: comment.trim() || null,
        answers: answers.length ? answers : null,
      });

      setSubmitted(true);

      const nextGoogleUrl = String(response.googleReviewUrl || '').trim();
      if (nextGoogleUrl) {
        setGoogleReviewUrl(nextGoogleUrl);
        try {
          window.location.assign(nextGoogleUrl);
        } catch {
        }
      }
    } catch (e: any) {
      const msg = String(e?.message || 'Erro ao enviar avaliação');
      if (msg.toLowerCase().includes('já foi respondido') || msg.toLowerCase().includes('ja foi respondido')) {
        setInviteStatus((prev) => (prev ? { ...prev, used: true } : { valid: true, used: true }));
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const renderStars = (value: number | null, onChange: (v: number) => void) => {
    return (
      <div className="flex justify-center gap-2 sm:gap-4 w-full" role="radiogroup">
        {[1, 2, 3, 4, 5].map((star) => {
          const isActive = value !== null && star <= value;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => onChange(star)}
              className="group relative p-2 outline-none touch-manipulation transition-transform active:scale-90"
              aria-label={`Avaliar com ${star} estrela${star > 1 ? 's' : ''}`}
            >
              <Star
                className={`h-10 w-10 sm:h-12 sm:w-12 transition-all duration-300 ease-out ${
                  isActive
                    ? 'fill-amber-400 text-amber-400 scale-110 drop-shadow-sm'
                    : 'fill-transparent text-slate-200 group-hover:text-slate-300 group-hover:scale-105'
                }`}
              />
            </button>
          );
        })}
      </div>
    );
  };

  if (inviteStatus?.used) {
    return (
      <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 sm:p-6 font-sans">
        <div className="w-full max-w-[480px] bg-white rounded-[24px] sm:rounded-[32px] shadow-[0_8px_40px_-12px_rgba(0,0,0,0.08)] p-8 sm:p-12 text-center transition-all">
          <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-10 h-10 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-3">
            Link já utilizado
          </h1>
          <p className="text-slate-500 text-base">
            Essa avaliação já foi respondida anteriormente. Agradecemos muito pelo seu tempo!
          </p>
        </div>
      </main>
    );
  }

  if (submitted) {
    return (
      <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 sm:p-6 font-sans">
        <div className="w-full max-w-[480px] bg-white rounded-[24px] sm:rounded-[32px] shadow-[0_8px_40px_-12px_rgba(0,0,0,0.08)] p-8 sm:p-12 text-center transition-all">
          <div className="w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-10 h-10 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-3">
            Obrigado!
          </h1>
          <p className="text-slate-500 text-base mb-8">
            Sua avaliação foi enviada com sucesso e é muito importante para nós.
          </p>

          {googleReviewUrl && (
            <div className="space-y-4 pt-6 border-t border-slate-100">
              <p className="text-sm text-slate-500">
                Gostaria de compartilhar sua experiência no Google?
              </p>
              <a
                href={googleReviewUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex w-full items-center justify-center rounded-2xl bg-[#4285F4] px-6 py-4 text-white font-semibold text-lg hover:bg-[#3367D6] active:scale-[0.98] transition-all duration-200 shadow-sm"
              >
                Avaliar no Google
              </a>
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-[560px] bg-white rounded-[24px] sm:rounded-[32px] shadow-[0_8px_40px_-12px_rgba(0,0,0,0.08)] p-6 sm:p-10 md:p-12 transition-all">
        
        <header className="mb-10 text-center">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-2">
            Como foi sua experiência?
          </h1>
          <p className="text-slate-500 text-sm sm:text-base">
            Sua opinião é fundamental para continuarmos evoluindo.
          </p>
        </header>

        <section className="space-y-10">
          <article>
            <h2 className="text-center text-slate-800 font-medium text-lg sm:text-xl mb-6 leading-snug px-2">
              {(campaignConfig?.questions?.main || 'De 1 a 5, qual a probabilidade de você indicar nossa empresa a um amigo?').trim()}
            </h2>
            {renderStars(rating, setRating)}
          </article>

          {Boolean((campaignConfig?.askService ?? campaignConfig?.askServiceProfessional)) && bookingContext?.service && (
            <article className="pt-8 border-t border-slate-100">
              <h2 className="text-center text-slate-800 font-medium text-lg sm:text-xl mb-6 leading-snug px-2">
                {(campaignConfig?.questions?.service || 'O que achou do serviço "{{service}}"?')
                  .split('{{service}}')
                  .join(bookingContext.service.name)
                  .split('{{professional}}')
                  .join('')
                  .split('{{staff}}')
                  .join('')}
              </h2>
              {renderStars(serviceRating, setServiceRating)}
            </article>
          )}

          {Boolean((campaignConfig?.askProfessional ?? campaignConfig?.askServiceProfessional)) && bookingContext?.professional && (
            <article className="pt-8 border-t border-slate-100">
              <h2 className="text-center text-slate-800 font-medium text-lg sm:text-xl mb-6 leading-snug px-2">
                {(campaignConfig?.questions?.professional || 'O que achou do atendimento de "{{professional}}"?')
                  .split('{{professional}}')
                  .join(bookingContext.professional.name)
                  .split('{{staff}}')
                  .join(bookingContext.professional.name)
                  .split('{{service}}')
                  .join('')}
              </h2>
              {renderStars(professionalRating, setProfessionalRating)}
            </article>
          )}

          <div className="pt-4">
            <label htmlFor="comment" className="block text-sm font-semibold text-slate-700 mb-3 ml-1">
              Deseja deixar um comentário? <span className="text-slate-400 font-normal">(Opcional)</span>
            </label>
            <textarea
              id="comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={4}
              placeholder="Conte-nos o que você mais gostou ou o que podemos melhorar..."
              className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:bg-white focus:ring-4 focus:ring-blue-600/10 focus:border-blue-600 outline-none resize-none transition-all duration-200 text-slate-700 placeholder:text-slate-400 text-base"
            />
          </div>

          {error && (
            <div className="flex items-center gap-3 p-4 bg-red-50 text-red-600 rounded-2xl text-sm font-medium animate-in fade-in slide-in-from-bottom-2">
              <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              {error}
            </div>
          )}

          <div className="pt-2">
            <button
              onClick={handleSubmit}
              disabled={submitting || rating === null}
              className="w-full bg-blue-600 hover:bg-blue-700 active:scale-[0.98] disabled:bg-slate-100 disabled:text-slate-400 disabled:active:scale-100 text-white font-semibold py-4 sm:py-5 px-6 rounded-2xl transition-all duration-200 text-lg flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-5 w-5" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Enviando...
                </>
              ) : (
                'Enviar Avaliação'
              )}
            </button>
          </div>
        </section>

      </div>
    </main>
  );
}