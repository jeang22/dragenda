import { useState, useEffect, useMemo } from 'react';
import { CustomerSession } from '@/pages/public-booking/types';
import { getPublicAgendaClubMe, getPublicAgendaPaymentPublicKey, unsubscribePublicAgendaClub, subscribePublicAgendaClub } from '@/services/publicAgenda';

export function useClubSubscription({ ui, customerSession, resolvedCompanyId }: { ui: import("@/services/publicAgenda").PublicAgendaUiConfig; customerSession: import("@/pages/public-booking/types").CustomerSession; resolvedCompanyId: string }) {

  const [clubMeLoading, setClubMeLoading] = useState(false);
  const [clubMeSubscribed, setClubMeSubscribed] = useState<boolean | null>(null);
  const [clubMeError, setClubMeError] = useState<string | null>(null);
  const [clubMePlanId, setClubMePlanId] = useState<string | null>(null);
  const [clubMeMpStatus, setClubMeMpStatus] = useState<string | null>(null);

  const [clubSelectedPlanId, setClubSelectedPlanId] = useState<string>('');
  const [clubActionLoading, setClubActionLoading] = useState(false);
  const [clubPublicKey, setClubPublicKey] = useState<string>('');
  const [clubPayerEmail, setClubPayerEmail] = useState<string>('');
  const [clubCardNumber, setClubCardNumber] = useState('');
  const [clubCardName, setClubCardName] = useState('');
  const [clubCardExpMonth, setClubCardExpMonth] = useState('');
  const [clubCardExpYear, setClubCardExpYear] = useState('');
  const [clubCardCvv, setClubCardCvv] = useState('');
  const [clubCardDoc, setClubCardDoc] = useState('');

  const [clubPageOpen, setClubPageOpen] = useState(false);

  useEffect(() => {
    const plans = (ui?.subscriptionClub as any)?.plans as any[] | undefined;
    if (!Array.isArray(plans) || plans.length === 0) return;
    if (clubSelectedPlanId) return;
    const firstEnabled = plans.find((p) => p && p.enabled !== false) || plans[0];
    if (firstEnabled?.id) setClubSelectedPlanId(String(firstEnabled.id));
  }, [ui?.subscriptionClub, clubSelectedPlanId]);

  useEffect(() => {
    if (!customerSession?.customer) return;
    const email = String(customerSession.customer.email || '').trim();
    if (email && !clubPayerEmail) setClubPayerEmail(email);
  }, [customerSession?.customer?.email, clubPayerEmail]);

  const reloadClubMe = async (session: CustomerSession) => {
    if (!resolvedCompanyId) return;
    if (!ui?.subscriptionClub?.enabled) {
      setClubMeSubscribed(null);
      setClubMePlanId(null);
      setClubMeMpStatus(null);
      return;
    }
    setClubMeLoading(true);
    setClubMeError(null);
    try {
      const resp = await getPublicAgendaClubMe({ companyId: resolvedCompanyId, token: session.token });
      setClubMeSubscribed(Boolean((resp as any)?.subscribed));
      setClubMePlanId(((resp as any)?.planId != null ? String((resp as any)?.planId) : '').trim() || null);
      setClubMeMpStatus(((resp as any)?.mpStatus != null ? String((resp as any)?.mpStatus) : '').trim() || null);
    } catch (e: any) {
      setClubMeError(String(e?.message || 'Falha ao carregar assinatura'));
      setClubMeSubscribed(null);
      setClubMePlanId(null);
      setClubMeMpStatus(null);
    } finally {
      setClubMeLoading(false);
    }
  };

  const loadMercadoPagoSdk = async () => {
    if ((window as any).MercadoPago) return;
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://sdk.mercadopago.com/js/v2';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Falha ao carregar SDK do Mercado Pago'));
      document.body.appendChild(script);
    });
  };

  const ensureClubPublicKey = async () => {
    if (clubPublicKey) return clubPublicKey;
    const resp = await getPublicAgendaPaymentPublicKey(resolvedCompanyId);
    const key = String((resp as any)?.publicKey || '').trim();
    if (!key) throw new Error('Chave pública do Mercado Pago não configurada.');
    setClubPublicKey(key);
    return key;
  };

  const tokenizeClubCard = async () => {
    const key = await ensureClubPublicKey();
    await loadMercadoPagoSdk();
    const mp = new (window as any).MercadoPago(key, { locale: 'pt-BR' });
    const result = await mp.card.createToken({
      cardNumber: clubCardNumber.replace(/\s+/g, ''),
      cardholderName: clubCardName,
      cardExpirationMonth: clubCardExpMonth,
      cardExpirationYear: clubCardExpYear,
      securityCode: clubCardCvv,
      identificationType: 'CPF',
      identificationNumber: clubCardDoc.replace(/\D/g, ''),
    });
    if (!result?.id) {
      const msg = result?.error?.message || 'Falha ao tokenizar cartão';
      throw new Error(msg);
    }
    return result.id as string;
  };

  const clubPlans = useMemo(() => {
    const plans = (ui?.subscriptionClub as any)?.plans;
    if (Array.isArray(plans) && plans.length > 0) return plans as any[];
    if (ui?.subscriptionClub?.enabled) {
      return [
        {
          id: 'default',
          enabled: true,
          imageUrl: null,
          title: ui?.subscriptionClub?.title || 'Assinatura',
          description: ui?.subscriptionClub?.description || null,
          benefits: ui?.subscriptionClub?.benefits || [],
          priceCents: ui?.subscriptionClub?.priceCents ?? null,
        },
      ];
    }
    return [] as any[];
  }, [ui?.subscriptionClub]);

  const selectedClubPlan = useMemo(() => {
    const id = String(clubSelectedPlanId || '').trim();
    if (!id) return clubPlans.find((p) => p?.enabled !== false) || clubPlans[0] || null;
    return clubPlans.find((p) => String(p?.id || '').trim() === id) || clubPlans[0] || null;
  }, [clubPlans, clubSelectedPlanId]);

  const selectedClubPlanImageUrl = useMemo(() => {
    const raw = (selectedClubPlan as any)?.imageUrl;
    const url = String(raw || '').trim();
    return url || null;
  }, [selectedClubPlan]);

  const clubSelectedPriceCents = useMemo(() => {
    const cents = Number((selectedClubPlan as any)?.priceCents);
    return Number.isFinite(cents) ? cents : null;
  }, [selectedClubPlan]);

  const clubNeedsCard = useMemo(() => {
    const cents = Number(clubSelectedPriceCents);
    return Number.isFinite(cents) && cents > 0;
  }, [clubSelectedPriceCents]);

  const activeClubPlanIsSelected = useMemo(() => {
    const explicit = String(clubSelectedPlanId || '').trim();
    if (explicit) return true;
    return Boolean(String((selectedClubPlan as any)?.id || '').trim());
  }, [clubSelectedPlanId, selectedClubPlan]);

  const handleSubscribeOrChangeClub = async () => {
    if (!customerSession?.token) {
      setClubMeError('Faça login para assinar.');
      return;
    }
    if (!resolvedCompanyId) return;
    if (!selectedClubPlan?.id) {
      setClubMeError('Selecione um plano.');
      return;
    }

    setClubMeError(null);
    setClubActionLoading(true);
    try {
      if (clubMeSubscribed && clubMePlanId && clubMePlanId !== String(selectedClubPlan.id)) {
        await unsubscribePublicAgendaClub({ companyId: resolvedCompanyId, token: customerSession.token });
      }

      let cardToken: string | undefined;
      if (clubNeedsCard) {
        const email = String(clubPayerEmail || '').trim();
        if (!email) throw new Error('Informe seu e-mail para assinar.');
        cardToken = await tokenizeClubCard();
      }

      await subscribePublicAgendaClub({
        companyId: resolvedCompanyId,
        token: customerSession.token,
        planId: String(selectedClubPlan.id),
        payerEmail: clubPayerEmail || undefined,
        cardToken,
      });

      await reloadClubMe(customerSession);
    } catch (e: any) {
      setClubMeError(String(e?.message || 'Falha ao atualizar assinatura'));
    } finally {
      setClubActionLoading(false);
    }
  };

  const handleCancelClub = async () => {
    if (!customerSession?.token) return;
    setClubMeError(null);
    setClubActionLoading(true);
    try {
      await unsubscribePublicAgendaClub({ companyId: resolvedCompanyId, token: customerSession.token });
      await reloadClubMe(customerSession);
    } catch (e: any) {
      setClubMeError(String(e?.message || 'Falha ao cancelar assinatura'));
    } finally {
      setClubActionLoading(false);
    }
  };

  return { reloadClubMe, setClubMeSubscribed, setClubMeError, setClubMePlanId, setClubMeMpStatus, ensureClubPublicKey, loadMercadoPagoSdk, setClubPageOpen, clubMeSubscribed, clubMeMpStatus, clubMeError, clubPageOpen, selectedClubPlanImageUrl, clubMePlanId, clubPlans, clubSelectedPlanId, selectedClubPlan, setClubSelectedPlanId, clubNeedsCard, clubPayerEmail, setClubPayerEmail, clubCardNumber, setClubCardNumber, clubCardName, setClubCardName, clubCardExpMonth, setClubCardExpMonth, clubCardExpYear, setClubCardExpYear, clubCardCvv, setClubCardCvv, clubCardDoc, setClubCardDoc, clubMeLoading, clubActionLoading, handleSubscribeOrChangeClub, handleCancelClub };
}
