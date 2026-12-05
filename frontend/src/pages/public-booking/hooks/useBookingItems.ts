import React from 'react';
import { PublicAgendaBusyInterval, PublicAgendaService } from '@/services/publicAgenda';
import { useMemo } from 'react';
import { ItemSelection } from '@/pages/public-booking/types';

export function useBookingItems({ isPastDate, services, getWeekday, professionals, getRangesForDay, companyWorkingHours, intersectRanges, todayString, busyCache, busyKey, timeToMinutes, minutesToTime, selections, items, samePerson, setItems, setSelections, setModalServiceId }: { isPastDate: (dateStr: string) => boolean; services: import("@/services/publicAgenda").PublicAgendaService[]; getWeekday: (dateStr: string) => number; professionals: import("@/services/publicAgenda").PublicAgendaProfessional[]; getRangesForDay: (hours: import("@/services/publicAgenda").PublicAgendaWorkingHoursDay[], weekday: number) => { start: string; end: string; }[]; companyWorkingHours: import("@/services/publicAgenda").PublicAgendaWorkingHoursDay[]; intersectRanges: (a: { start: string; end: string; }[], b: { start: string; end: string; }[]) => { start: string; end: string; }[]; todayString: string; busyCache: Record<string, import("@/services/publicAgenda").PublicAgendaBusyInterval[]>; busyKey: (date: string, proId: string) => string; timeToMinutes: (timeStr: string) => number; minutesToTime: (minutes: number) => string; selections: import("@/pages/public-booking/types").SelectionState; items: import("@/pages/public-booking/types").BookingItem[]; samePerson: boolean; setItems: React.Dispatch<React.SetStateAction<import("@/pages/public-booking/types").BookingItem[]>>; setSelections: React.Dispatch<React.SetStateAction<import("@/pages/public-booking/types").SelectionState>>; setModalServiceId: React.Dispatch<React.SetStateAction<string>> }) {


  const getAvailableSlots = (
    serviceId: string,
    dateStr: string,
    proId: string | null,
    busyOverride?: PublicAgendaBusyInterval[]
  ) => {
    if (!dateStr || isPastDate(dateStr)) return [] as string[];
    const service = services.find((s) => s.id === serviceId);
    const duration = Math.max(0, service?.durationMinutes || 0);
    const weekday = getWeekday(dateStr);
    const professional = proId ? professionals.find((p) => p.id === proId) : null;
    const companyRanges = getRangesForDay(companyWorkingHours, weekday);
    const professionalRanges = getRangesForDay(professional?.workingHours || [], weekday);

    let ranges: Array<{ start: string; end: string }> = [];
    if (professionalRanges.length && companyRanges.length) ranges = intersectRanges(professionalRanges, companyRanges);
    else if (professionalRanges.length) ranges = professionalRanges;
    else if (companyRanges.length) ranges = companyRanges;

    const now = new Date();
    const isToday = dateStr === todayString;
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const step = 30;

    const busy = busyOverride || busyCache[busyKey(dateStr, proId || '')] || [];
    const busyIntervals = busy
      .map((b) => {
        const s = new Date(b.startsAt);
        const e = new Date(b.endsAt);
        if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
        const sMin = s.getHours() * 60 + s.getMinutes();
        const eMin = e.getHours() * 60 + e.getMinutes();
        if (!Number.isFinite(sMin) || !Number.isFinite(eMin)) return null;
        if (eMin <= sMin) return null;
        return { start: Math.max(0, Math.min(24 * 60, sMin)), end: Math.max(0, Math.min(24 * 60, eMin)) };
      })
      .filter(Boolean) as Array<{ start: number; end: number }>;

    const isBusyAt = (startMin: number) => {
      const endMin = startMin + duration;
      for (const b of busyIntervals) {
        if (startMin < b.end && b.start < endMin) return true;
      }
      return false;
    };

    if (ranges.length === 0) return [] as string[];

    const ceilToStep = (m: number, s: number) => Math.ceil(m / s) * s;
    const floorToStep = (m: number, s: number) => Math.floor(m / s) * s;

    const slots: string[] = [];
    for (const r of ranges) {
      const rawStartM = timeToMinutes(r.start);
      const rawEndM = timeToMinutes(r.end);
      const startM = ceilToStep(rawStartM, step);
      const endM = floorToStep(rawEndM, step);
      for (let t = startM; t <= endM; t += step) {
        if (isToday && t < nowMinutes) continue;
        if (duration > 0 && t + duration > rawEndM) continue;
        if (isBusyAt(t)) continue;
        slots.push(minutesToTime(t));
      }
    }
    return Array.from(new Set(slots)).sort();
  };

  const checkOverlap = (idA: string, idB: string) => {
    const selA = selections[idA];
    const selB = selections[idB];
    if (!selA?.time || !selB?.time || !selA?.date || !selB?.date || selA.date !== selB.date) return false;
    const startA = timeToMinutes(selA.time);
    const endA = startA + (services.find((s) => s.id === items.find((i) => i.id === idA)?.serviceId)?.durationMinutes || 0);
    const startB = timeToMinutes(selB.time);
    const endB = startB + (services.find((s) => s.id === items.find((i) => i.id === idB)?.serviceId)?.durationMinutes || 0);
    return startA < endB && startB < endA;
  };


  const getConflictsFor = (itemId: string) => {
    if (samePerson == null) return [] as string[];

    if (samePerson === true) {
      return Object.keys(selections).filter((otherId) => otherId !== itemId && checkOverlap(itemId, otherId));
    }

    const current = selections[itemId];
    const currentProId = String(current?.proId || '').trim();
    if (!currentProId) return [] as string[];

    return Object.keys(selections).filter((otherId) => {
      if (otherId === itemId) return false;
      const other = selections[otherId];
      const otherProId = String(other?.proId || '').trim();
      if (!otherProId || otherProId !== currentProId) return false;
      return checkOverlap(itemId, otherId);
    });
  };


  const selectedServiceCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) map.set(it.serviceId, (map.get(it.serviceId) || 0) + 1);
    return map;
  }, [items]);


  const selectedItems = items;

  const selectedItemsDetailed = useMemo(() => {
    return selectedItems
      .map((it) => ({
        item: it,
        service: services.find((s) => s.id === it.serviceId) || null,
        selection: selections[it.id],
      }))
      .filter((x) => !!x.service);
  }, [selectedItems, selections, services]);


  const totalPrice = selectedItemsDetailed.reduce((sum, x) => sum + (x.service?.price || 0), 0);

  const categories = Array.from(new Set(services.map(s => s.category).filter(Boolean))).sort((a, b) => String(a).localeCompare(String(b), 'pt-BR'));


  const singleSelectedService = selectedItemsDetailed.length === 1 ? selectedItemsDetailed[0]?.service : null;

  const singleSelectedDeposit = singleSelectedService?.deposit || null;

  const singleSelectedDepositEnabled = Boolean(singleSelectedDeposit?.enabled);

  const makeId = () => {
    try {
      // @ts-ignore
      return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    } catch {
      return `${Date.now()}-${Math.random()}`;
    }
  };


  const addServiceItem = (service: PublicAgendaService) => {
    addServiceItems(service, 1);
  };


  const addServiceItems = (service: PublicAgendaService, qtyRaw: number) => {
    const qty = Math.max(1, Math.min(10, Math.floor(Number(qtyRaw) || 1)));
    const ids = Array.from({ length: qty }).map(() => makeId());

    setItems((prev) => [...prev, ...ids.map((id) => ({ id, serviceId: service.id }))]);
    setSelections((prev) => {
      const next = { ...prev };
      for (const id of ids) {
        next[id] = { proId: '', date: '', time: '', attendeeProfileId: null };
      }
      return next;
    });

    setModalServiceId(null);
  };


  const removeItem = (itemId: string) => {
    setItems((prev) => prev.filter((x) => x.id !== itemId));
    setSelections((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };


  const updateSelection = (itemId: string, field: keyof ItemSelection, value: string) => {
    setSelections(prev => {
      const next = { ...prev };
      const current = { ...(prev[itemId] || { proId: '', date: '', time: '', attendeeProfileId: null }), [field]: value } as ItemSelection;
      if (field === 'date' || field === 'proId') current.time = '';

      if (field === 'time') {
        const v = String(value || '').trim();
        if (!/^([01]\d|2[0-3]):(00|30)$/.test(v)) {
          current.time = '';
        } else if (!current.date || !current.proId) {
          current.time = '';
        } else {
          const it = items.find((x) => x.id === itemId);
          const serviceId = it?.serviceId;
          if (!serviceId) {
            current.time = '';
          } else {
            const slots = getAvailableSlots(serviceId, current.date, current.proId);
            if (!slots.includes(v)) current.time = '';
          }
        }
      }
      next[itemId] = current;
      return next;
    });
  };


  const isConfigurationValid = useMemo(() => {
    if (items.length === 0) return false;
    if (samePerson == null) return false;
    const itemIds = items.map((i) => i.id);
    const allFilled = itemIds.every(id => selections[id]?.proId && selections[id]?.date && selections[id]?.time);
    if (!allFilled) return false;
    for (const it of items) {
      const sel = selections[it.id];
      if (!sel) return false;
      const slots = getAvailableSlots(it.serviceId, sel.date, sel.proId);
      if (!slots.includes(sel.time)) return false;
    }
    for (let i = 0; i < itemIds.length; i++) {
      for (let j = i + 1; j < itemIds.length; j++) {
        if (!checkOverlap(itemIds[i], itemIds[j])) continue;
        if (samePerson === true) return false;
        const selA = selections[itemIds[i]];
        const selB = selections[itemIds[j]];
        if (!selA?.proId || !selB?.proId) return false;
        if (selA.proId === selB.proId) return false;
      }
    }
    return true;
  }, [companyWorkingHours, items, professionals, samePerson, selections, services]);


  const isAttendeeAssignmentValid = useMemo(() => {
    if (samePerson == null) return false;
    if (samePerson === true) return true;
    return items.every((it) => {
      const sel = selections[it.id];
      return !!(sel?.attendeeProfileId && String(sel.attendeeProfileId).trim());
    });
  }, [items, samePerson, selections]);

  return { getAvailableSlots, singleSelectedService, singleSelectedDepositEnabled, singleSelectedDeposit, isAttendeeAssignmentValid, selectedItemsDetailed, categories, selectedServiceCounts, totalPrice, getConflictsFor, removeItem, updateSelection, isConfigurationValid, addServiceItems };
}
