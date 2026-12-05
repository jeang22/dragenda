import React from 'react';
import { useState } from 'react';

export function useWaitlistModal({ getWeekday, getRangesForDay, companyWorkingHours, professionals, intersectRanges, selections, setAuthError }: { getWeekday: (dateStr: string) => number; getRangesForDay: (hours: import("@/services/publicAgenda").PublicAgendaWorkingHoursDay[], weekday: number) => { start: string; end: string; }[]; companyWorkingHours: import("@/services/publicAgenda").PublicAgendaWorkingHoursDay[]; professionals: import("@/services/publicAgenda").PublicAgendaProfessional[]; intersectRanges: (a: { start: string; end: string; }[], b: { start: string; end: string; }[]) => { start: string; end: string; }[]; selections: import("@/pages/public-booking/types").SelectionState; setAuthError: React.Dispatch<React.SetStateAction<string>> }) {

  const [waitlistModalOpen, setWaitlistModalOpen] = useState(false);

  const [waitlistModalItemId, setWaitlistModalItemId] = useState<string | null>(null);

  const [waitlistModalSubmitting, setWaitlistModalSubmitting] = useState(false);

  const [waitlistModalError, setWaitlistModalError] = useState<string | null>(null);

  const [waitlistModalNotes, setWaitlistModalNotes] = useState('');

  const [waitlistModalWindow, setWaitlistModalWindow] = useState({ start: '09:00', end: '12:00' });

  const [waitlistModalAnyProfessional, setWaitlistModalAnyProfessional] = useState(false);

  const [waitlistJoinedByItemId, setWaitlistJoinedByItemId] = useState<Record<string, boolean>>({});


  const getDefaultWaitlistWindow = (dateStr: string, proId: string | null) => {
    const weekday = getWeekday(dateStr);
    const companyRanges = getRangesForDay(companyWorkingHours, weekday);
    const professional = proId ? professionals.find((p) => p.id === proId) : null;
    const proRanges = professional?.workingHours?.length ? getRangesForDay(professional.workingHours, weekday) : [];
    const ranges = proRanges.length ? intersectRanges(companyRanges, proRanges) : companyRanges;
    const first = ranges[0];
    return {
      start: first?.start || '09:00',
      end: first?.end || '12:00',
    };
  };


  const openWaitlistModal = (itemId: string) => {
    const sel = selections[itemId];
    const date = String(sel?.date || '').trim();
    const proId = String(sel?.proId || '').trim() || null;
    if (!date) return;
    setWaitlistModalError(null);
    setAuthError(null);
    setWaitlistModalNotes('');
    setWaitlistModalWindow(getDefaultWaitlistWindow(date, proId));
    setWaitlistModalAnyProfessional(false);
    setWaitlistModalItemId(itemId);
    setWaitlistModalOpen(true);
  };


  const closeWaitlistModal = () => {
    setWaitlistModalOpen(false);
    setWaitlistModalItemId(null);
    setWaitlistModalError(null);
    setWaitlistModalSubmitting(false);
  };

  return { openWaitlistModal, waitlistJoinedByItemId, waitlistModalOpen, waitlistModalItemId, waitlistModalAnyProfessional, closeWaitlistModal, waitlistModalError, setWaitlistModalAnyProfessional, setWaitlistModalWindow, getDefaultWaitlistWindow, waitlistModalWindow, waitlistModalNotes, setWaitlistModalNotes, waitlistModalSubmitting, setWaitlistModalError, setWaitlistModalSubmitting, setWaitlistJoinedByItemId };
}
