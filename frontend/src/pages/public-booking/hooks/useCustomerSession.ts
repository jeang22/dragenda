import React from 'react';
import { useState, useEffect } from 'react';
import { CustomerTabKey, CustomerSession } from '@/pages/public-booking/types';
import { PublicAgendaBooking, getPublicAgendaBookingsMe, loginPublicAgendaCustomer, registerPublicAgendaCustomer } from '@/services/publicAgenda';

export function useCustomerSession({ resolvedCompanyId, customerStorageKey, setCustomerSession, customerSession, reloadClubMe, ui, setCustomerDrawerOpen, setClubMeSubscribed, setClubMeError, setClubMePlanId, setClubMeMpStatus, setAuthError, setError }: { resolvedCompanyId: string; customerStorageKey: string; setCustomerSession: React.Dispatch<React.SetStateAction<import("@/pages/public-booking/types").CustomerSession>>; customerSession: import("@/pages/public-booking/types").CustomerSession; reloadClubMe: (session: import("@/pages/public-booking/types").CustomerSession) => Promise<void>; ui: import("@/services/publicAgenda").PublicAgendaUiConfig; setCustomerDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>; setClubMeSubscribed: React.Dispatch<React.SetStateAction<boolean>>; setClubMeError: React.Dispatch<React.SetStateAction<string>>; setClubMePlanId: React.Dispatch<React.SetStateAction<string>>; setClubMeMpStatus: React.Dispatch<React.SetStateAction<string>>; setAuthError: React.Dispatch<React.SetStateAction<string>>; setError: React.Dispatch<React.SetStateAction<string>> }) {

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  const [authLoading, setAuthLoading] = useState(false);

  const [authForm, setAuthForm] = useState({ identifier: '', password: '', name: '', phone: '', email: '', birthDate: '', });


  const [customerTab, setCustomerTab] = useState<CustomerTabKey>('agendamentos');

  const [bookingsUpcoming, setBookingsUpcoming] = useState<PublicAgendaBooking[]>([]);

  const [bookingsPast, setBookingsPast] = useState<PublicAgendaBooking[]>([]);

  const [bookingsLoading, setBookingsLoading] = useState(false);

  const [bookingsError, setBookingsError] = useState<string | null>(null);


  useEffect(() => {
    if (!resolvedCompanyId) return;
    try {
      const stored = localStorage.getItem(customerStorageKey);
      if (!stored) return;
      const parsed = JSON.parse(stored) as CustomerSession;
      if (!parsed?.token || !parsed?.customer?.id) return;
      setCustomerSession(parsed);
    } catch {
      localStorage.removeItem(customerStorageKey);
    }
  }, [customerStorageKey, resolvedCompanyId]);


  useEffect(() => {
    if (!customerSession?.token) return;
    reloadCustomerBookings(customerSession);
    reloadClubMe(customerSession);
  }, [customerSession?.token, resolvedCompanyId, ui?.subscriptionClub?.enabled]);


  const handleCustomerLogout = () => {
    setCustomerSession(null);
    localStorage.removeItem(customerStorageKey);
    setCustomerDrawerOpen(false);

    setBookingsUpcoming([]);
    setBookingsPast([]);
    setBookingsError(null);
    setClubMeSubscribed(null);
    setClubMeError(null);
    setClubMePlanId(null);
    setClubMeMpStatus(null);
  };


  const reloadCustomerBookings = async (session: CustomerSession) => {
    if (!resolvedCompanyId) return;
    setBookingsLoading(true);
    setBookingsError(null);
    try {
      const [up, past] = await Promise.all([
        getPublicAgendaBookingsMe({ companyId: resolvedCompanyId, token: session.token, scope: 'upcoming' }),
        getPublicAgendaBookingsMe({ companyId: resolvedCompanyId, token: session.token, scope: 'past' }),
      ]);
      const listUp = Array.isArray((up as any)?.bookings) ? ((up as any).bookings as PublicAgendaBooking[]) : [];
      const listPast = Array.isArray((past as any)?.bookings) ? ((past as any).bookings as PublicAgendaBooking[]) : [];
      setBookingsUpcoming(listUp);
      setBookingsPast(listPast);
    } catch (e: any) {
      setBookingsError(String(e?.message || 'Falha ao carregar agendamentos'));
    } finally {
      setBookingsLoading(false);
    }
  };


  const isAuthPasswordValid = authForm.password.length >= 6;


  const handleAuthSubmit = async (): Promise<CustomerSession | null> => {
    if (!resolvedCompanyId) {
      setAuthError('Empresa inválida.');
      return null;
    }
    setAuthError(null);
    setError(null);

    try {
      setAuthLoading(true);
      let session: CustomerSession | null = null;

      if (authMode === 'login') {
        if (!authForm.identifier || !authForm.password) {
          setAuthError('Informe o E-mail ou WhatsApp e a senha.');
          return null;
        }
        if (!isAuthPasswordValid) {
          setAuthError('A senha precisa ter no mínimo 6 caracteres.');
          return null;
        }
        const resp = await loginPublicAgendaCustomer({ companyId: resolvedCompanyId, identifier: authForm.identifier, password: authForm.password });
        if (!resp?.token || !resp?.customer) throw new Error('Falha ao autenticar.');
        session = { token: resp.token, customer: resp.customer };
      } else {
        if (!authForm.name || !authForm.phone || !authForm.email || !authForm.password || !authForm.birthDate) {
          setAuthError('Preencha todos os campos.');
          return null;
        }
        if (!isAuthPasswordValid) {
          setAuthError('A senha precisa ter no mínimo 6 caracteres.');
          return null;
        }
        const resp = await registerPublicAgendaCustomer({
          companyId: resolvedCompanyId,
          name: authForm.name,
          phone: authForm.phone,
          email: authForm.email,
          password: authForm.password,
          birthDate: authForm.birthDate,
        });
        if (!resp?.token || !resp?.customer) throw new Error('Falha ao criar conta.');
        session = { token: resp.token, customer: resp.customer };
      }

      setCustomerSession(session);
      localStorage.setItem(customerStorageKey, JSON.stringify(session));

      setCustomerTab('agendamentos');
      try {
        await Promise.all([reloadCustomerBookings(session), reloadClubMe(session)]);
      } catch {
        // ignore
      }
      return session;
    } catch (err: any) {
      setAuthError(String(err?.message || 'Falha ao autenticar'));
      return null;
    } finally {
      setAuthLoading(false);
    }
  };

  return { handleAuthSubmit, authForm, setAuthLoading, reloadCustomerBookings, handleCustomerLogout, setCustomerTab, customerTab, bookingsError, bookingsLoading, bookingsUpcoming, setBookingsError, bookingsPast, authMode, setAuthMode, setAuthForm, isAuthPasswordValid, authLoading };
}
