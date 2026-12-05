import { useState, useMemo, useEffect } from 'react';
import { PublicAgendaBooking, PublicAgendaBusyInterval, getPublicAgendaBusy } from '@/services/publicAgenda';

export function useRescheduleFlow({ resolvedCompanyId, getAvailableSlots }: { resolvedCompanyId: string; getAvailableSlots: (serviceId: string, dateStr: string, proId: string, busyOverride?: import("@/services/publicAgenda").PublicAgendaBusyInterval[]) => string[] }) {


  const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false);

  const [rescheduleBooking, setRescheduleBooking] = useState<PublicAgendaBooking | null>(null);

  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false);

  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  const [rescheduleForm, setRescheduleForm] = useState<{ date: string; time: string; professionalKey: string | null }>({
    date: '', time: '', professionalKey: null,
  });


  const [rescheduleBusyCache, setRescheduleBusyCache] = useState<Record<string, PublicAgendaBusyInterval[]>>({});

  const rescheduleBusyKey = (date: string, proId: string | null) => `reschedule::${date}::${proId || 'any'}`;


  const rescheduleProKeyForSlots = useMemo(() => {
    const selected = rescheduleForm.professionalKey != null ? String(rescheduleForm.professionalKey).trim() : '';
    if (selected) return selected;
    const fromBooking = rescheduleBooking?.professionalKey != null ? String(rescheduleBooking.professionalKey).trim() : '';
    return fromBooking || null;
  }, [rescheduleBooking?.professionalKey, rescheduleForm.professionalKey]);


  useEffect(() => {
    if (!rescheduleModalOpen || !rescheduleBooking) return;
    if (!resolvedCompanyId) return;
    const date = String(rescheduleForm.date || '').trim();
    const proKey = rescheduleProKeyForSlots;
    if (!date || !proKey) return;

    const k = rescheduleBusyKey(date, proKey);
    if (rescheduleBusyCache[k] != null) return;

    let alive = true;
    (async () => {
      try {
        const resp = await getPublicAgendaBusy({ companyId: resolvedCompanyId, date, professionalKey: proKey });
        if (!alive) return;
        const list = Array.isArray((resp as any)?.busy) ? ((resp as any).busy as PublicAgendaBusyInterval[]) : [];
        setRescheduleBusyCache((prev) => ({ ...prev, [k]: list }));
      } catch {
        if (!alive) return;
        setRescheduleBusyCache((prev) => ({ ...prev, [k]: [] }));
      }
    })();

    return () => { alive = false; };
  }, [resolvedCompanyId, rescheduleBooking, rescheduleBusyCache, rescheduleForm.date, rescheduleModalOpen, rescheduleProKeyForSlots]);


  const rescheduleDateStr = String(rescheduleForm.date || '').trim();

  const rescheduleServiceId = useMemo(
    () => (rescheduleBooking?.serviceKey != null ? String(rescheduleBooking.serviceKey).trim() : ''),
    [rescheduleBooking?.serviceKey]
  );

  const rescheduleBusyCacheKey = useMemo(() => {
    if (!rescheduleDateStr || !rescheduleProKeyForSlots) return '';
    return rescheduleBusyKey(rescheduleDateStr, rescheduleProKeyForSlots);
  }, [rescheduleDateStr, rescheduleProKeyForSlots]);

  const rescheduleBusyList = rescheduleBusyCacheKey ? rescheduleBusyCache[rescheduleBusyCacheKey] : null;


  const rescheduleSlots = useMemo(() => {
    if (!rescheduleModalOpen || !rescheduleBooking) return [] as string[];
    if (!rescheduleServiceId || !rescheduleDateStr || !rescheduleProKeyForSlots) return [] as string[];
    const list = Array.isArray(rescheduleBusyList) ? rescheduleBusyList : undefined;
    return getAvailableSlots(rescheduleServiceId, rescheduleDateStr, rescheduleProKeyForSlots, list);
  }, [rescheduleBooking, rescheduleBusyList, rescheduleDateStr, rescheduleModalOpen, rescheduleProKeyForSlots, rescheduleServiceId]);


  useEffect(() => {
    if (!rescheduleModalOpen) return;
    if (rescheduleBusyList == null) return;
    const t = String(rescheduleForm.time || '').trim();
    if (!t) return;
    if (!rescheduleSlots.includes(t)) setRescheduleForm((p) => ({ ...p, time: '' }));
  }, [rescheduleBusyList, rescheduleForm.time, rescheduleModalOpen, rescheduleSlots]);

  return { setRescheduleBooking, setRescheduleError, setRescheduleForm, setRescheduleModalOpen, rescheduleModalOpen, rescheduleBooking, rescheduleSubmitting, rescheduleError, rescheduleForm, rescheduleProKeyForSlots, rescheduleBusyKey, rescheduleBusyCache, setRescheduleSubmitting };
}
