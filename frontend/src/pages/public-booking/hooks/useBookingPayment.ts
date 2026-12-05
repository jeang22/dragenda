import React from 'react';
import { useState, useEffect, useMemo } from 'react';
import { getPublicAgendaBookingPaymentStatus } from '@/services/publicAgenda';

export function useBookingPayment({ ui, singleSelectedService, singleSelectedDepositEnabled, singleSelectedDeposit, ensureClubPublicKey, loadMercadoPagoSdk, resolvedCompanyId, customerSession, setSuccess }: { ui: import("@/services/publicAgenda").PublicAgendaUiConfig; singleSelectedService: import("@/services/publicAgenda").PublicAgendaService; singleSelectedDepositEnabled: boolean; singleSelectedDeposit: { enabled: boolean; type?: "percent" | "fixed"; value?: number; }; ensureClubPublicKey: () => Promise<string>; loadMercadoPagoSdk: () => Promise<void>; resolvedCompanyId: string; customerSession: import("@/pages/public-booking/types").CustomerSession; setSuccess: React.Dispatch<React.SetStateAction<{ bookingIds: string[]; summary?: { serviceName: string; date: string; time: string; professionalName?: string; attendeeName?: string; }[]; sent?: { whatsapp: boolean; email: boolean; }; }>> }) {


  const [bookingPayEnabled, setBookingPayEnabled] = useState(false);

  const [bookingPayMode, setBookingPayMode] = useState<'deposit' | 'full'>('deposit');

  const [bookingPayMethod, setBookingPayMethod] = useState<'pix' | 'card'>('pix');

  const [bookingPayPayerEmail, setBookingPayPayerEmail] = useState('');

  const [bookingPayCardNumber, setBookingPayCardNumber] = useState('');

  const [bookingPayCardName, setBookingPayCardName] = useState('');

  const [bookingPayCardExpMonth, setBookingPayCardExpMonth] = useState('');

  const [bookingPayCardExpYear, setBookingPayCardExpYear] = useState('');

  const [bookingPayCardCvv, setBookingPayCardCvv] = useState('');

  const [bookingPayCardDoc, setBookingPayCardDoc] = useState('');

  const [bookingPayment, setBookingPayment] = useState<any | null>(null);

  const [bookingPaymentBookingId, setBookingPaymentBookingId] = useState<string | null>(null);

  const [bookingPaymentError, setBookingPaymentError] = useState<string | null>(null);

  const [bookingPaymentChecking, setBookingPaymentChecking] = useState(false);


  const bookingPaymentsConfig = ui?.payments;

  const bookingPayAllowDeposit = bookingPaymentsConfig?.allowDeposit !== false;

  const bookingPayAllowFull = bookingPaymentsConfig?.allowFull !== false;

  const bookingPayCanPix = bookingPaymentsConfig?.acceptPix !== false;

  const bookingPayCanCard = bookingPaymentsConfig?.acceptCard === true;

  const bookingPayHasAnyMethod = bookingPayCanPix || bookingPayCanCard;


  useEffect(() => {
    const enabled = Boolean(bookingPaymentsConfig?.enabled);
    setBookingPayEnabled(enabled);
    if (!enabled) return;

    if (bookingPayMethod === 'card' && !bookingPayCanCard && bookingPayCanPix) setBookingPayMethod('pix');
    if (bookingPayMethod === 'pix' && !bookingPayCanPix && bookingPayCanCard) setBookingPayMethod('card');
  }, [bookingPaymentsConfig?.enabled, bookingPayCanCard, bookingPayCanPix, bookingPayMethod]);


  const singleDepositAmount = useMemo(() => {
    if (!singleSelectedService || !singleSelectedDepositEnabled) return 0;
    const price = Number(singleSelectedService.price || 0) || 0;
    const type = singleSelectedDeposit?.type === 'fixed' ? 'fixed' : 'percent';
    const value = Number((singleSelectedDeposit as any)?.value || 0) || 0;
    if (!(price > 0) || !(value > 0)) return 0;
    if (type === 'fixed') return Math.max(0, Math.min(price, value));
    return Math.max(0, Math.min(price, (price * value) / 100));
  }, [singleSelectedDepositEnabled, singleSelectedDeposit?.type, (singleSelectedDeposit as any)?.value, singleSelectedService?.price]);


  const bookingPayAmount = useMemo(() => {
    if (!singleSelectedService) return 0;
    if (!bookingPayEnabled || !bookingPayHasAnyMethod) return 0;
    const price = Number(singleSelectedService.price || 0) || 0;
    if (!(price > 0)) return 0;
    if (bookingPayMode === 'full') return bookingPayAllowFull ? price : 0;
    return bookingPayAllowDeposit ? singleDepositAmount : 0;
  }, [bookingPayAllowDeposit, bookingPayAllowFull, bookingPayEnabled, bookingPayHasAnyMethod, bookingPayMode, singleDepositAmount, singleSelectedService?.price]);


  const tokenizeBookingCard = async () => {
    const key = await ensureClubPublicKey();
    await loadMercadoPagoSdk();
    const mp = new (window as any).MercadoPago(key, { locale: 'pt-BR' });
    const result = await mp.card.createToken({
      cardNumber: bookingPayCardNumber.replace(/\s+/g, ''),
      cardholderName: bookingPayCardName,
      cardExpirationMonth: bookingPayCardExpMonth,
      cardExpirationYear: bookingPayCardExpYear,
      securityCode: bookingPayCardCvv,
      identificationType: 'CPF',
      identificationNumber: bookingPayCardDoc.replace(/\D/g, ''),
    });
    if (!result?.id) {
      const msg = result?.error?.message || 'Falha ao tokenizar cartão';
      throw new Error(msg);
    }
    return result.id as string;
  };

  
  const checkBookingPaymentStatus = async () => {
    if (!resolvedCompanyId || !customerSession?.token || !bookingPaymentBookingId) return;
    setBookingPaymentChecking(true);
    setBookingPaymentError(null);
    try {
      const resp = await getPublicAgendaBookingPaymentStatus({
        companyId: resolvedCompanyId,
        bookingId: bookingPaymentBookingId,
        token: customerSession.token,
      });
      if ((resp as any)?.payment) setBookingPayment((resp as any).payment);
      const bookingStatus = String((resp as any)?.bookingStatus || '').toUpperCase();
      if (bookingStatus === 'CONFIRMED') {
        setSuccess({ bookingIds: [bookingPaymentBookingId], summary: [] });
        setBookingPayment(null);
        setBookingPaymentBookingId(null);
      }
    } catch (e: any) {
      setBookingPaymentError(String(e?.message || 'Falha ao consultar pagamento'));
    } finally {
      setBookingPaymentChecking(false);
    }
  };

  
  useEffect(() => {
    if (!bookingPaymentBookingId) return;
    if (!customerSession?.token) return;
    const status = String(bookingPayment?.status || '').toLowerCase();
    if (status === 'approved') return;
    const t = window.setInterval(() => {
      checkBookingPaymentStatus().catch(() => null);
    }, 8000);
    return () => window.clearInterval(t);
  }, [bookingPaymentBookingId, customerSession?.token, bookingPayment?.paymentId]);

  return { setBookingPaymentError, bookingPayEnabled, bookingPayHasAnyMethod, bookingPayAmount, bookingPayMethod, bookingPayCanCard, bookingPayPayerEmail, tokenizeBookingCard, bookingPayMode, bookingPayCanPix, setBookingPayment, setBookingPaymentBookingId, bookingPaymentBookingId, bookingPayment, bookingPaymentError, checkBookingPaymentStatus, bookingPaymentChecking, bookingPayAllowDeposit, singleDepositAmount, setBookingPayMode, bookingPayAllowFull, setBookingPayMethod, setBookingPayPayerEmail, bookingPayCardNumber, setBookingPayCardNumber, bookingPayCardName, setBookingPayCardName, bookingPayCardExpMonth, setBookingPayCardExpMonth, bookingPayCardExpYear, setBookingPayCardExpYear, bookingPayCardCvv, setBookingPayCardCvv, bookingPayCardDoc, setBookingPayCardDoc };
}
