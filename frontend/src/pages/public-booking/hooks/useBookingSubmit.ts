import React from 'react';
import { FormEvent, useEffect } from 'react';
import { createPublicAgendaBookingsBatch, createPublicAgendaBooking } from '@/services/publicAgenda';

export function useBookingSubmit({ resolvedCompanyId, setError, setSubmitting, setAuthError, setBookingPaymentError, samePerson, customerSession, handleAuthSubmit, isAttendeeAssignmentValid, authForm, bookingPayEnabled, bookingPayHasAnyMethod, singleSelectedDepositEnabled, bookingPayAmount, selectedItemsDetailed, profiles, selections, singleAttendeeProfileId, professionals, setSuccess, bookingPayMethod, bookingPayCanCard, bookingPayPayerEmail, tokenizeBookingCard, bookingPayMode, bookingPayCanPix, setBookingPayment, setBookingPaymentBookingId, setAuthLoading, setStep, setItems, setSelections, setSamePerson, setSingleAttendeeProfileId, setNewProfileForm, setNewProfileTargetItemId, setProfilesError, setModalServiceId, setModalAddQty, success, reloadCustomerBookings }: { resolvedCompanyId: string; setError: React.Dispatch<React.SetStateAction<string>>; setSubmitting: React.Dispatch<React.SetStateAction<boolean>>; setAuthError: React.Dispatch<React.SetStateAction<string>>; setBookingPaymentError: React.Dispatch<React.SetStateAction<string>>; samePerson: boolean; customerSession: import("@/pages/public-booking/types").CustomerSession; handleAuthSubmit: () => Promise<import("@/pages/public-booking/types").CustomerSession>; isAttendeeAssignmentValid: boolean; authForm: { identifier: string; password: string; name: string; phone: string; email: string; birthDate: string; }; bookingPayEnabled: boolean; bookingPayHasAnyMethod: boolean; singleSelectedDepositEnabled: boolean; bookingPayAmount: number; selectedItemsDetailed: { item: import("@/pages/public-booking/types").BookingItem; service: import("@/services/publicAgenda").PublicAgendaService; selection: import("@/pages/public-booking/types").ItemSelection; }[]; profiles: import("@/services/publicAgenda").PublicAgendaCustomerProfile[]; selections: import("@/pages/public-booking/types").SelectionState; singleAttendeeProfileId: string; professionals: import("@/services/publicAgenda").PublicAgendaProfessional[]; setSuccess: React.Dispatch<React.SetStateAction<{ bookingIds: string[]; summary?: { serviceName: string; date: string; time: string; professionalName?: string; attendeeName?: string; }[]; sent?: { whatsapp: boolean; email: boolean; }; }>>; bookingPayMethod: "pix" | "card"; bookingPayCanCard: boolean; bookingPayPayerEmail: string; tokenizeBookingCard: () => Promise<string>; bookingPayMode: "deposit" | "full"; bookingPayCanPix: boolean; setBookingPayment: React.Dispatch<any>; setBookingPaymentBookingId: React.Dispatch<React.SetStateAction<string>>; setAuthLoading: React.Dispatch<React.SetStateAction<boolean>>; setStep: React.Dispatch<React.SetStateAction<number>>; setItems: React.Dispatch<React.SetStateAction<import("@/pages/public-booking/types").BookingItem[]>>; setSelections: React.Dispatch<React.SetStateAction<import("@/pages/public-booking/types").SelectionState>>; setSamePerson: React.Dispatch<React.SetStateAction<boolean>>; setSingleAttendeeProfileId: React.Dispatch<React.SetStateAction<string>>; setNewProfileForm: React.Dispatch<React.SetStateAction<{ name: string; birthDate: string; }>>; setNewProfileTargetItemId: React.Dispatch<React.SetStateAction<string>>; setProfilesError: React.Dispatch<React.SetStateAction<string>>; setModalServiceId: React.Dispatch<React.SetStateAction<string>>; setModalAddQty: React.Dispatch<React.SetStateAction<number>>; success: { bookingIds: string[]; summary?: { serviceName: string; date: string; time: string; professionalName?: string; attendeeName?: string; }[]; sent?: { whatsapp: boolean; email: boolean; }; }; reloadCustomerBookings: (session: import("@/pages/public-booking/types").CustomerSession) => Promise<void> }) {


  const scrollToNewProfile = () => {
    try {
      document.getElementById('new-profile-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch {
      // ignore
    }
  };


  const handleFinalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!resolvedCompanyId) { setError('Empresa inválida.'); return; }
    setSubmitting(true);
    setError(null);
    setAuthError(null);
    setBookingPaymentError(null);
    try {
      if (samePerson == null) {
        setAuthError('Selecione se é para a mesma pessoa.');
        return;
      }

      let session = customerSession;
      if (!session?.token) {
        session = await handleAuthSubmit();
        if (!session?.token) return;
      }

      if (samePerson === false && !isAttendeeAssignmentValid) {
        setAuthError('Selecione a pessoa atendida em cada serviço antes de confirmar.');
        return;
      }

      const customerName = session?.customer?.name || authForm.name || '';
      const customerPhone = session?.customer?.phone || authForm.phone || '';
      const customerEmail = session?.customer?.email || authForm.email || '';
      const digits = String(customerPhone || '').replace(/\D+/g, '');
      const bookingIds: string[] = [];
      let lastNotifications: any = null;
      const sentFrom = (n: any) => ({ whatsapp: Boolean(n?.whatsappSent), email: Boolean(n?.emailSent) });
      const summary: Array<{ serviceName: string; date: string; time: string; professionalName?: string | null; attendeeName?: string | null }> = [];

      const requiresPayment = Boolean(bookingPayEnabled && bookingPayHasAnyMethod && singleSelectedDepositEnabled && bookingPayAmount > 0);
      if (requiresPayment && selectedItemsDetailed.length !== 1) {
        setError('Pagamento está disponível apenas para 1 serviço por vez.');
        return;
      }

      if (!requiresPayment && selectedItemsDetailed.length > 1) {
        const profilesById = new Map((profiles || []).map((p) => [p.id, p] as const));

        const itemsPayload = selectedItemsDetailed.map((row) => {
          const service = row.service;
          const sel = selections[row.item.id];
          const startsAt = new Date(`${sel.date}T${sel.time}:00`);

          const attendeeProfileId =
            samePerson === true
              ? (singleAttendeeProfileId || 'self')
              : (sel.attendeeProfileId || null);

          const proName = professionals.find((p) => p.id === sel.proId)?.name || null;
          const attendeeName = attendeeProfileId === 'self' || !attendeeProfileId
            ? (session?.customer?.name || customerName || null)
            : (profilesById.get(attendeeProfileId)?.name || null);

          summary.push({
            serviceName: service?.name || service.id,
            date: sel.date,
            time: sel.time,
            professionalName: proName,
            attendeeName,
          });

          return {
            startsAt: startsAt.toISOString(),
            serviceKey: service.id,
            professionalKey: sel.proId || null,
            attendeeProfileId,
          };
        });

        const resp = await createPublicAgendaBookingsBatch({
          companyId: resolvedCompanyId,
          phone: digits,
          customerName,
          notes: customerEmail ? `Email: ${customerEmail}` : null,
          items: itemsPayload,
          token: session?.token,
        });

        const ids = Array.isArray((resp as any)?.bookingIds) ? ((resp as any).bookingIds as string[]) : [];
        if (!ids.length) throw new Error('Falha ao reservar horários.');
        bookingIds.push(...ids);
        setSuccess({ bookingIds, summary, sent: sentFrom((resp as any)?.notifications) });
        return;
      }

      for (const row of selectedItemsDetailed) {
        const service = row.service;
        const sel = selections[row.item.id];
        const startsAt = new Date(`${sel.date}T${sel.time}:00`);

        const attendeeProfileId =
          samePerson === true
            ? (singleAttendeeProfileId || 'self')
            : (sel.attendeeProfileId || null);

        let paymentPayload: any = null;
        if (requiresPayment) {
          if (bookingPayMethod === 'card') {
            if (!bookingPayCanCard) throw new Error('Pagamento com cartão indisponível.');
            const email = String(bookingPayPayerEmail || customerEmail || '').trim();
            if (!email) throw new Error('Informe seu e-mail para pagar com cartão.');
            const cardToken = await tokenizeBookingCard();
            paymentPayload = { mode: bookingPayMode, method: 'card', payerEmail: email, cardToken };
          } else {
            if (!bookingPayCanPix) throw new Error('Pagamento com Pix indisponível.');
            paymentPayload = { mode: bookingPayMode, method: 'pix' };
          }
        }
        
        const resp = await createPublicAgendaBooking({
          companyId: resolvedCompanyId,
          phone: digits,
          serviceKey: service.id,
          professionalKey: sel.proId || null,
          customerName,
          attendeeProfileId,
          startsAt: startsAt.toISOString(),
          notes: customerEmail ? `Email: ${customerEmail}` : null,
          payment: paymentPayload,
          token: session?.token
        });

        if (resp?.bookingId) bookingIds.push(resp.bookingId);
        lastNotifications = (resp as any)?.notifications || lastNotifications;

        if ((resp as any)?.payment && String((resp as any)?.bookingStatus || '').toUpperCase() === 'PENDING_PAYMENT') {
          setBookingPayment((resp as any).payment);
          setBookingPaymentBookingId(String((resp as any)?.bookingId));
          setSuccess(null);
          return;
        }

        const proName = professionals.find((p) => p.id === sel.proId)?.name || null;
        const profilesById = new Map((profiles || []).map((p) => [p.id, p] as const));
        const attendeeName = attendeeProfileId === 'self' || !attendeeProfileId ? (session?.customer?.name || customerName || null) : (profilesById.get(attendeeProfileId)?.name || null);

        summary.push({
          serviceName: service?.name || service.id,
          date: sel.date,
          time: sel.time,
          professionalName: proName,
          attendeeName,
        });
      }
      setSuccess({ bookingIds, summary, sent: sentFrom(lastNotifications) });
    } catch (err: any) { setError(String(err?.message || 'Falha ao reservar horário.')); }
    finally { setSubmitting(false); setAuthLoading(false); }
  };


  const resetFlow = () => {
    setStep(1);
    setItems([]);
    setSelections({});
    setSamePerson(null);
    setSingleAttendeeProfileId('self');
    setNewProfileForm({ name: '', birthDate: '' });
    setNewProfileTargetItemId(null);
    setProfilesError(null);
    setAuthError(null);
    setError(null);
    setSubmitting(false);
    setModalServiceId(null);
    setModalAddQty(1);
    setSuccess(null);
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch {}
  };


  useEffect(() => {
    if (!success) return;
    // A lista "Meus horários" só era carregada no login; atualiza para mostrar a reserva recém-criada.
    if (customerSession) void reloadCustomerBookings(customerSession);
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch {}
  }, [success?.bookingIds?.join('|')]);

  return { resetFlow, scrollToNewProfile, handleFinalSubmit };
}
