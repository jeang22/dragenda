import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { getAgendaProfessionals, type AgendaProfessional } from '@/agenda/services/agendaProfessionals.service';
import { getAgendaServices, type AgendaService } from '@/agenda/services/agendaServices.service';
import { getAgendaClients, saveAgendaClients, type AgendaClient } from '@/agenda/services/agendaClients.service';
import {
  createAgendaBlock,
  createAgendaBookingAdmin,
  cancelAgendaBookingAdmin,
  deleteAgendaBlock,
  getAgendaBlocks,
  getAgendaBookingsRange,
  rescheduleAgendaBooking,
  type AgendaBlock,
  type AgendaBooking,
} from '@/agenda/services/agendaAttendance.service';
import { T } from '@/agenda/profile/terms';
import { Dialog } from '@/shared/ui/Dialog';
import { appLogger } from '@/utils/logger';
import { MONTHS_SHORT, WEEKDAYS, dayLabel } from './AgendaPage.dayLabel';
import { buildMonthGrid, buildWeekDays, hhmm, pad2, timeHHMM, toYYYYMMDDLocal } from './AgendaPage.buildMonthGrid';
import { ALL, Icons, buildRescheduledIso, buildRescheduledIsoWithTime, initials, isCancelledStatus, minutesOfDay, monthLabel, statusInfo } from './AgendaPage.shared';
import { AgendaPageCreateClientSearch } from '@/agenda/pages/AgendaPage/AgendaPageCreateClientSearch';
import { AgendaPageBloqueioDeHorario } from '@/agenda/pages/AgendaPage/AgendaPageBloqueioDeHorario';
import { AgendaPageSection } from '@/agenda/pages/AgendaPage/AgendaPageSection';

export function AgendaPage() {
  const [loading, setLoading] = useState(true);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [professionals, setProfessionals] = useState<AgendaProfessional[]>([]);
  const [professionalId, setProfessionalId] = useState<string>('');
  const [view, setView] = useState<'month' | 'week' | 'day'>('day'); // Default para mobile-first

  const [monthAnchor, setMonthAnchor] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [dayAnchor, setDayAnchor] = useState<Date>(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return now;
  });

  const month = useMemo(() => buildMonthGrid(monthAnchor), [monthAnchor]);
  const week = useMemo(() => buildWeekDays(dayAnchor), [dayAnchor]);
  const [bookings, setBookings] = useState<AgendaBooking[]>([]);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<AgendaBlock[]>([]);
  const [blockFormOpen, setBlockFormOpen] = useState(false);
  const [blockDate, setBlockDate] = useState('');
  const [blockStart, setBlockStart] = useState('12:00');
  const [blockEnd, setBlockEnd] = useState('13:00');
  const [blockReason, setBlockReason] = useState('');
  const [blockProfessional, setBlockProfessional] = useState<string>('');
  const [blockSaving, setBlockSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [createServices, setCreateServices] = useState<AgendaService[]>([]);
  const [createClients, setCreateClients] = useState<AgendaClient[]>([]);
  const [createDate, setCreateDate] = useState(() => toYYYYMMDDLocal(new Date()));
  const [createTime, setCreateTime] = useState('09:00');
  const [createServiceKey, setCreateServiceKey] = useState<string>('');
  const [createProfessionalKey, setCreateProfessionalKey] = useState<string>('');
  const [createNotes, setCreateNotes] = useState<string>('');
  const [createSendWhatsappConfirmation, setCreateSendWhatsappConfirmation] = useState<boolean>(true);
  const [createSendEmailConfirmation, setCreateSendEmailConfirmation] = useState<boolean>(true);
  const [createCustomerEmail, setCreateCustomerEmail] = useState<string>('');
  const [createMode, setCreateMode] = useState<'existing' | 'new'>('existing');
  const [createExistingClientKey, setCreateExistingClientKey] = useState<string>('');
  const [createClientSearch, setCreateClientSearch] = useState<string>('');
  const [createNewClient, setCreateNewClient] = useState<{ name: string; phone: string }>({ name: '', phone: '' });

  // Serviços (nome e duração) para exibir na grade
  const [allServices, setAllServices] = useState<AgendaService[]>([]);
  useEffect(() => {
    let alive = true;
    getAgendaServices()
      .then((list) => { if (alive) setAllServices(Array.isArray(list) ? list : []); })
      .catch(() => { /* a grade funciona sem os nomes */ });
    return () => { alive = false; };
  }, []);
  const serviceById = useMemo(() => new Map(allServices.map((s) => [s.id, s] as const)), [allServices]);
  const bookingDuration = (b: AgendaBooking) => Math.max(15, Number(b.durationMinutes || serviceById.get(String(b.serviceKey || ''))?.durationMinutes) || 30);
  const bookingServiceName = (b: AgendaBooking) => (b.serviceKey ? serviceById.get(b.serviceKey)?.name || '' : b.serviceLabel || '');

  const openCreateModal = (prefill?: { date?: string; time?: string }) => {
    setCreateOpen(true);
    setCreateDate(prefill?.date || toYYYYMMDDLocal(dayAnchor));
    setCreateTime(prefill?.time || '09:00');
    setCreateServiceKey('');
    setCreateProfessionalKey(professionalId && professionalId !== ALL ? professionalId : '');
    setCreateNotes('');
    setCreateSendWhatsappConfirmation(true);
    setCreateSendEmailConfirmation(true);
    setCreateCustomerEmail('');
    setCreateMode('existing');
    setCreateExistingClientKey('');
    setCreateClientSearch('');
    setCreateNewClient({ name: '', phone: '' });
  };

  const normalizeEmail = (raw: string) => {
    const v = String(raw || '').trim().toLowerCase();
    return v || '';
  };

  useEffect(() => {
    if (!createOpen) return;
    let alive = true;
    (async () => {
      try {
        const [services, clients] = await Promise.all([
          getAgendaServices(),
          getAgendaClients(),
        ]);
        if (!alive) return;
        setCreateServices(Array.isArray(services) ? services.filter((s) => s?.active !== false) : []);
        setCreateClients(Array.isArray(clients) ? clients : []);
      } catch (e: any) {
        appLogger.error(e);
        toast.error(String(e?.message || 'Falha ao carregar dados do agendamento'));
      }
    })();
    return () => {
      alive = false;
    };
  }, [createOpen]);

  const createService = useMemo(() => createServices.find((s) => s.id === createServiceKey) || null, [createServices, createServiceKey]);

  const normalizePhoneDigits = (raw: string) => {
    const digits = String(raw || '').replace(/\D+/g, '').trim();
    if (digits.startsWith('55') && digits.length > 11) {
      const stripped = digits.slice(2);
      if (stripped.length === 10 || stripped.length === 11) return stripped;
    }
    return digits;
  };

  const clientOptions = useMemo(() => {
    const qRaw = String(createClientSearch || '').trim().toLowerCase();
    const qDigits = normalizePhoneDigits(qRaw);

    const all = createClients.flatMap((c) => {
      const base = [{ phone: c.phone, label: c.name ? `${c.name} — ${c.phone}` : c.phone, name: c.name || null }];
      const aliases = Array.isArray((c as any).aliases) ? ((c as any).aliases as string[]) : [];
      for (const a of aliases) {
        const name = String(a || '').trim();
        if (!name) continue;
        if (c.name && String(c.name).trim().toLowerCase() === name.toLowerCase()) continue;
        base.push({ phone: c.phone, label: `${name} — ${c.phone}`, name });
      }
      return base;
    });

    const filtered = !qRaw
      ? all
      : all.filter((o) => {
          const name = String(o.name || '').toLowerCase();
          const phone = normalizePhoneDigits(o.phone);
          const label = String(o.label || '').toLowerCase();
          if (qDigits && qDigits.length >= 3) return phone.includes(qDigits);
          return name.includes(qRaw) || label.includes(qRaw);
        });

    return filtered.sort((a, b) => String(a.label).localeCompare(String(b.label), 'pt-BR'));
  }, [createClients, createClientSearch]);

  const submitCreate = async () => {
    try {
      if (!createDate || !createTime) {
        toast.error('Informe data e horário.');
        return;
      }
      if (!createServiceKey) {
        toast.error('Selecione um serviço.');
        return;
      }

      const startsAtLocal = new Date(`${createDate}T${createTime}:00`);
      if (Number.isNaN(startsAtLocal.getTime())) {
        toast.error('Data/horário inválidos.');
        return;
      }

      let phone = '';
      let customerName: string | null = null;
      let customerEmail: string | null = null;

      if (createMode === 'existing') {
        const key = String(createExistingClientKey || '').trim();
        const [kPhone, kName] = key.split('||');
        phone = normalizePhoneDigits(kPhone || '');
        customerName = kName ? decodeURIComponent(kName) : null;

        const baseClient = createClients.find((c) => normalizePhoneDigits(c.phone) === phone) || null;
        customerEmail = normalizeEmail(createCustomerEmail) || normalizeEmail(String((baseClient as any)?.email || '')) || null;
      } else {
        phone = normalizePhoneDigits(createNewClient.phone || '');
        customerName = String(createNewClient.name || '').trim() || null;
        customerEmail = normalizeEmail(createCustomerEmail) || null;
      }

      if (!phone || phone.length < 8) {
        toast.error('Informe um telefone válido.');
        return;
      }

      setCreateLoading(true);

      const resp = await createAgendaBookingAdmin({
        phone,
        customerEmail,
        startsAt: startsAtLocal.toISOString(),
        serviceKey: createServiceKey,
        professionalKey: createProfessionalKey || null,
        customerName,
        notes: createNotes || null,
        confirm: true,
        sendWhatsappConfirmation: !!createSendWhatsappConfirmation,
        sendEmailConfirmation: !!createSendEmailConfirmation,
      });

      const booking = (resp as any)?.booking as AgendaBooking | null;
      if (booking) {
        if (professionalId === ALL || !booking.professionalKey || booking.professionalKey === professionalId) {
          setBookings((prev) => {
            const next = [...prev, booking];
            next.sort((a, b) => (a.startsAt > b.startsAt ? 1 : -1));
            return next;
          });
        }
      }

      if (createMode === 'new') {
        const existing = createClients.find((c) => normalizePhoneDigits(c.phone) === phone) || null;
        if (!existing) {
          const nowIso = new Date().toISOString();
          const nextClient: AgendaClient = {
            phone,
            name: customerName,
            email: customerEmail,
            originFirst: 'atendimento',
            originLast: 'atendimento',
            createdAt: nowIso,
            updatedAt: nowIso,
            lastInteractionAt: nowIso,
            lastVisitAt: startsAtLocal.toISOString(),
            serviceHistory: [],
            professionalKeys: createProfessionalKey ? [createProfessionalKey] : [],
            reviews: [],
          };
          const nextClients = [nextClient, ...createClients];
          setCreateClients(nextClients);
          try {
            await saveAgendaClients(nextClients);
          } catch {
            // best-effort
          }
        }
      }

      toast.success('Agendamento criado.');
      setCreateOpen(false);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao criar agendamento'));
    } finally {
      setCreateLoading(false);
    }
  };

  const cancelBooking = async (bookingId: string) => {
    const id = String(bookingId || '').trim();
    if (!id) return;
    const ok = window.confirm('Cancelar este agendamento?');
    if (!ok) return;

    const reason = window.prompt('Motivo (opcional):') || null;
    try {
      await cancelAgendaBookingAdmin({ bookingId: id, reason });
      setBookings((prev) => prev.filter((b) => b.id !== id));
      toast.success('Agendamento cancelado.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao cancelar agendamento'));
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const list = await getAgendaProfessionals();
        if (!alive) return;
        const active = Array.isArray(list) ? list.filter((p) => p?.active !== false) : [];
        setProfessionals(active);
        if (!professionalId) setProfessionalId(ALL);
      } catch (e: any) {
        appLogger.error(e);
        toast.error(String(e?.message || `Falha ao carregar ${T.professionalsLower}`));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const range = useMemo(() => {
    if (view === 'month') return { start: month.start, end: month.end };
    if (view === 'week') return { start: week.start, end: week.end };
    const dayKey = toYYYYMMDDLocal(dayAnchor);
    return { start: dayKey, end: dayKey };
  }, [dayAnchor, month.end, month.start, view, week.end, week.start]);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!professionalId) {
        setBookings([]);
        return;
      }
      const proFilter = professionalId === ALL ? undefined : professionalId;
      try {
        setLoadingBookings(true);
        const resp = await getAgendaBookingsRange({ start: range.start, end: range.end, professionalKey: proFilter });
        if (!alive) return;
        const items = Array.isArray((resp as any)?.bookings) ? ((resp as any).bookings as AgendaBooking[]) : [];
        setBookings(items);
      } catch (e: any) {
        appLogger.error(e);
        if (alive) setBookings([]);
      } finally {
        if (alive) setLoadingBookings(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [professionalId, range.end, range.start]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const resp = await getAgendaBlocks();
        if (!alive) return;
        const list = Array.isArray(resp?.blocks) ? resp.blocks : [];
        setBlocks(list);
      } catch (e) {
        appLogger.error(e);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const bookingByDay = useMemo(() => {
    const map = new Map<string, AgendaBooking[]>();
    for (const b of bookings) {
      const d = new Date(b.startsAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      const arr = map.get(key) || [];
      arr.push(b);
      map.set(key, arr);
    }
    for (const [k, arr] of map.entries()) {
      arr.sort((a, b) => (a.startsAt > b.startsAt ? 1 : -1));
      map.set(k, arr);
    }
    return map;
  }, [bookings]);

  const bookingById = useMemo(() => {
    const map = new Map<string, AgendaBooking>();
    for (const b of bookings) map.set(b.id, b);
    return map;
  }, [bookings]);

  const selectedProfessional = useMemo(() => {
    if (!professionalId || professionalId === ALL) return null;
    return professionals.find((p) => p.id === professionalId) || null;
  }, [professionalId, professionals]);

  const goPrevMonth = () => {
    setMonthAnchor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  };

  const goNextMonth = () => {
    setMonthAnchor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  };

  const goThisMonth = () => {
    const now = new Date();
    setMonthAnchor(new Date(now.getFullYear(), now.getMonth(), 1));
  };

  const goPrevDay = () => {
    setDayAnchor((d) => {
      const next = new Date(d);
      next.setDate(next.getDate() - 1);
      return next;
    });
  };

  const blockByDay = useMemo(() => {
    const map = new Map<string, AgendaBlock[]>();
    for (const b of blocks) {
      if (professionalId !== ALL && b.professionalKey && b.professionalKey !== professionalId) continue;
      const d = new Date(b.startsAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = toYYYYMMDDLocal(d);
      const arr = map.get(key) || [];
      arr.push(b);
      map.set(key, arr);
    }
    for (const [k, arr] of map.entries()) {
      arr.sort((a, b) => (a.startsAt > b.startsAt ? 1 : -1));
      map.set(k, arr);
    }
    return map;
  }, [blocks, professionalId]);

  const goNextDay = () => {
    setDayAnchor((d) => {
      const next = new Date(d);
      next.setDate(next.getDate() + 1);
      return next;
    });
  };

  const goThisDay = () => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    setDayAnchor(now);
  };

  const goPrevWeek = () => {
    setDayAnchor((d) => {
      const next = new Date(d);
      next.setDate(next.getDate() - 7);
      return next;
    });
  };

  const goNextWeek = () => {
    setDayAnchor((d) => {
      const next = new Date(d);
      next.setDate(next.getDate() + 7);
      return next;
    });
  };

  const handleDropToDate = async (targetDateKey: string, bookingId: string) => {
    if (!bookingId) return;
    const booking = bookingById.get(bookingId);
    if (!booking) return;
    const nextIso = buildRescheduledIso(targetDateKey, booking);
    if (!nextIso) return;
    if (booking.startsAt === nextIso) return;

    setReschedulingId(bookingId);
    try {
      const resp = await rescheduleAgendaBooking({ bookingId, startsAt: nextIso, professionalKey: booking.professionalKey });
      if (!resp?.success || !resp?.booking) throw new Error('Falha ao reagendar.');
      const updated = resp.booking;
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, ...updated } : b)));
      toast.success('Agendamento reagendado.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao reagendar'));
    } finally {
      setReschedulingId(null);
    }
  };

  const changeBookingTime = async (bookingId: string) => {
    const booking = bookingById.get(String(bookingId || '').trim());
    if (!booking) return;

    const current = timeHHMM(booking.startsAt);
    const nextTime = window.prompt('Novo horário (HH:MM):', current);
    if (nextTime == null) return;
    const nextIso = buildRescheduledIsoWithTime(booking, nextTime);
    if (!nextIso) {
      toast.error('Horário inválido. Use HH:MM (ex: 09:30).');
      return;
    }
    if (booking.startsAt === nextIso) return;

    setReschedulingId(booking.id);
    try {
      const resp = await rescheduleAgendaBooking({ bookingId: booking.id, startsAt: nextIso, professionalKey: booking.professionalKey });
      if (!resp?.success || !resp?.booking) throw new Error('Falha ao alterar horário.');
      const updated = resp.booking;
      setBookings((prev) => prev.map((b) => (b.id === booking.id ? { ...b, ...updated } : b)));
      toast.success('Horário alterado.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao alterar horário'));
    } finally {
      setReschedulingId(null);
    }
  };

  const openBlockForm = () => {
    if (!blockDate) {
      const base = view === 'day' ? dayAnchor : new Date();
      setBlockDate(toYYYYMMDDLocal(base));
    }
    setBlockFormOpen((v) => !v);
  };

  const saveBlock = async () => {
    const date = String(blockDate || '').trim();
    const start = String(blockStart || '').trim();
    const end = String(blockEnd || '').trim();
    if (!date || !start || !end) {
      toast.error('Informe data, início e fim.');
      return;
    }
    const startIso = new Date(`${date}T${start}:00`).toISOString();
    const endIso = new Date(`${date}T${end}:00`).toISOString();
    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      toast.error('Fim precisa ser após início.');
      return;
    }

    setBlockSaving(true);
    try {
      const resp = await createAgendaBlock({
        startsAt: startIso,
        endsAt: endIso,
        professionalKey: blockProfessional || null,
        reason: blockReason || null,
      });
      if (!resp?.success || !resp?.block) throw new Error('Falha ao criar bloqueio.');
      setBlocks((prev) => [resp.block, ...prev]);
      toast.success('Bloqueio criado.');
      setBlockReason('');
      setBlockProfessional('');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao criar bloqueio'));
    } finally {
      setBlockSaving(false);
    }
  };

  const removeBlock = async (blockId: string) => {
    try {
      await deleteAgendaBlock(blockId);
      setBlocks((prev) => prev.filter((b) => b.id !== blockId));
      toast.success('Bloqueio removido.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao remover bloqueio'));
    }
  };

  // --- Apresentação ---
  const todayKey = toYYYYMMDDLocal(new Date());
  const dayKey = toYYYYMMDDLocal(dayAnchor);
  const nowMin = (() => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); })();

  const toneVar = (status: unknown) => {
    const cls = statusInfo(status).cls;
    if (cls === 'ui-status-confirmed') return 'rgb(var(--st-confirmed-fg))';
    if (cls === 'ui-status-cancelled') return 'rgb(var(--st-cancelled-fg))';
    if (cls === 'ui-status-done') return 'rgb(var(--n-400))';
    return 'rgb(var(--st-pending-fg))';
  };

  const timeToMin = (t: string) => {
    const [h, m] = String(t || '').split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
  };

  /** Linha do tempo do dia: ocupados, bloqueios, livres e intervalos fora do expediente. */
  const dayTimeline = useMemo(() => {
    type Ev =
      | { kind: 'booking'; start: number; end: number; booking: AgendaBooking }
      | { kind: 'block'; start: number; end: number; block: AgendaBlock };
    type Row = Ev | { kind: 'free'; start: number; end: number } | { kind: 'off'; start: number; end: number };

    const list = bookingByDay.get(dayKey) || [];
    const active = list.filter((b) => !isCancelledStatus(b.status));
    const cancelled = list.filter((b) => isCancelledStatus(b.status));
    const blocksList = blockByDay.get(dayKey) || [];

    const events: Ev[] = [
      ...active.map((b) => {
        const s = minutesOfDay(b.startsAt) ?? 0;
        return { kind: 'booking' as const, start: s, end: s + bookingDuration(b), booking: b };
      }),
      ...blocksList.map((bl) => {
        const s = minutesOfDay(bl.startsAt) ?? 0;
        const e = minutesOfDay(bl.endsAt) ?? s + 30;
        return { kind: 'block' as const, start: s, end: Math.max(e, s + 15), block: bl };
      }),
    ].sort((a, b) => a.start - b.start);

    const allHours = selectedProfessional?.workingHours || [];
    const hasSchedule = allHours.length > 0;
    const ranges = allHours
      .filter((h) => h.weekday === dayAnchor.getDay())
      .map((h) => ({ s: timeToMin(h.start), e: timeToMin(h.end) }))
      .filter((r): r is { s: number; e: number } => r.s != null && r.e != null && r.e > r.s)
      .sort((a, b) => a.s - b.s);
    const allMode = professionalId === ALL;
    const dayOff = !allMode && hasSchedule && ranges.length === 0;

    const floor30 = (m: number) => Math.floor(m / 30) * 30;
    const ceil30 = (m: number) => Math.ceil(m / 30) * 30;
    const starts = [ranges[0]?.s ?? 8 * 60, ...events.map((e) => e.start)];
    const ends = [ranges[ranges.length - 1]?.e ?? 20 * 60, ...events.map((e) => e.end)];
    const dayStart = floor30(Math.min(...starts));
    const dayEnd = ceil30(Math.max(...ends));

    // Divide um intervalo vazio em "livre" (dentro do expediente) e "fora do expediente"
    const pushGap = (rows: Row[], from: number, to: number) => {
      if (to <= from || allMode) return;
      if (!hasSchedule) { rows.push({ kind: 'free', start: from, end: to }); return; }
      let cur = from;
      for (const r of ranges) {
        if (r.e <= cur || r.s >= to) continue;
        if (r.s > cur) rows.push({ kind: 'off', start: cur, end: Math.min(r.s, to) });
        const s = Math.max(cur, r.s);
        const e = Math.min(to, r.e);
        if (e > s) rows.push({ kind: 'free', start: s, end: e });
        cur = Math.max(cur, e);
      }
      if (cur < to) rows.push({ kind: 'off', start: cur, end: to });
    };

    const rows: Row[] = [];
    let cursor = dayStart;
    for (const ev of events) {
      if (ev.start > cursor) pushGap(rows, cursor, ev.start);
      rows.push(ev);
      cursor = Math.max(cursor, ev.end);
    }
    pushGap(rows, cursor, dayEnd);

    return { rows, cancelled, dayOff, bookedCount: active.length };
  }, [bookingByDay, blockByDay, dayKey, dayAnchor, selectedProfessional, serviceById, professionalId]);

  const freeSlotTimes = (start: number, end: number) => {
    if (dayKey < todayKey) return [] as number[];
    const out: number[] = [];
    for (let t = Math.ceil(start / 30) * 30; t + 30 <= end; t += 30) {
      if (dayKey === todayKey && t < nowMin) continue;
      out.push(t);
    }
    return out;
  };

  const navPrev = view === 'month' ? goPrevMonth : view === 'week' ? goPrevWeek : goPrevDay;
  const navNext = view === 'month' ? goNextMonth : view === 'week' ? goNextWeek : goNextDay;
  const navLabel = view === 'month'
    ? monthLabel(monthAnchor)
    : view === 'week'
      ? `${week.days[0].date.getDate()} ${MONTHS_SHORT[week.days[0].date.getMonth()]} – ${week.days[6].date.getDate()} ${MONTHS_SHORT[week.days[6].date.getMonth()]}`
      : dayLabel(dayAnchor);
  const isOnToday = view === 'month'
    ? monthAnchor.getMonth() === new Date().getMonth() && monthAnchor.getFullYear() === new Date().getFullYear()
    : view === 'week'
      ? week.days.some((d) => d.key === todayKey)
      : dayKey === todayKey;

  const goToDay = (d: Date) => {
    const next = new Date(d);
    next.setHours(0, 0, 0, 0);
    setDayAnchor(next);
    setView('day');
  };

  const summaryText = (() => {
    if (professionalId === ALL) {
      const n = bookings.filter((b) => !isCancelledStatus(b.status)).length;
      return `Toda a equipe · ${n === 0 ? 'nenhum agendamento' : n === 1 ? '1 agendamento' : `${n} agendamentos`} ${view === 'day' ? 'no dia' : 'no período'}`;
    }
    if (!selectedProfessional) return '';
    if (view === 'day') {
      const n = dayTimeline.bookedCount;
      return `${selectedProfessional.name} · ${n === 0 ? 'nenhum horário marcado' : n === 1 ? '1 horário marcado' : `${n} horários marcados`}`;
    }
    const n = bookings.filter((b) => !isCancelledStatus(b.status)).length;
    return `${selectedProfessional.name} · ${n === 1 ? '1 agendamento' : `${n} agendamentos`} no período`;
  })();

  const BookingActions = ({ b, compact }: { b: AgendaBooking; compact?: boolean }) => (
    <div className={`flex items-center gap-1.5 ${compact ? '' : 'flex-wrap'}`}>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); void changeBookingTime(b.id); }}
        onMouseDown={(e) => e.stopPropagation()}
        disabled={!!reschedulingId}
        className={`ui-btn ui-btn-secondary ${compact ? 'ui-btn-sm px-2' : 'ui-btn-sm'}`}
        aria-label={`Alterar horário de ${b.customerName || 'cliente'}`}
      >
        {compact ? <Icons.Clock /> : 'Alterar horário'}
      </button>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); void cancelBooking(b.id); }}
        onMouseDown={(e) => e.stopPropagation()}
        className={`ui-btn ui-btn-danger ${compact ? 'ui-btn-sm px-2' : 'ui-btn-sm'}`}
        aria-label={`Cancelar agendamento de ${b.customerName || 'cliente'}`}
      >
        {compact ? <Icons.Trash /> : 'Cancelar'}
      </button>
    </div>
  );

  const proLabel = (b: AgendaBooking) => (professionalId === ALL && b.professionalKey ? professionals.find((p) => p.id === b.professionalKey)?.name.split(' ').slice(-1)[0] || '' : '');

  /** Cartão compacto usado nas visões de semana e mês. */
  const BookingChip = ({ b, dense }: { b: AgendaBooking; dense?: boolean }) => {
    const cancelled = isCancelledStatus(b.status);
    const start = minutesOfDay(b.startsAt) ?? 0;
    const service = bookingServiceName(b);
    return (
      <div
        draggable={!reschedulingId && !cancelled}
        onDragStart={(e) => {
          if (reschedulingId || cancelled) return;
          e.dataTransfer.setData('text/plain', b.id);
        }}
        className={`group relative rounded-md border border-slate-200 bg-white pl-2.5 pr-2 py-1.5 border-l-[3px] ${cancelled ? 'opacity-60' : 'cursor-grab active:cursor-grabbing hover:border-slate-300'} ${reschedulingId === b.id ? 'opacity-50' : ''}`}
        style={{ borderLeftColor: toneVar(b.status) }}
        title={`${hhmm(start)} ${b.customerName || b.phone || 'Cliente'}${service ? ` · ${service}` : ''}${proLabel(b) ? ` · ${proLabel(b)}` : ''} · ${statusInfo(b.status).label}`}
      >
        <div className="flex items-center gap-1.5 text-xs">
          <span className="tabular font-semibold text-slate-900">{hhmm(start)}</span>
          {!dense && !cancelled ? <span className="tabular text-slate-500">– {hhmm(start + bookingDuration(b))}</span> : null}
        </div>
        <div className={`text-[13px] leading-snug truncate ${cancelled ? 'line-through text-slate-500' : 'text-slate-800 font-medium'}`}>
          {b.customerName || b.phone || 'Cliente'}
        </div>
        {!dense && (service || proLabel(b)) ? <div className="text-xs text-slate-500 truncate">{[service, proLabel(b)].filter(Boolean).join(' · ')}</div> : null}
        {dense && proLabel(b) ? <div className="text-[11px] text-slate-500 truncate">{proLabel(b)}</div> : null}
        {!dense && !cancelled ? (
          <div className="absolute right-1 top-1 hidden group-hover:flex group-focus-within:flex bg-white rounded-md">
            <BookingActions b={b} compact />
          </div>
        ) : null}
      </div>
    );
  };

  const BlockChip = ({ b }: { b: AgendaBlock }) => (
    <div
      className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
      style={{ backgroundImage: 'repeating-linear-gradient(135deg, rgb(var(--n-100)) 0 6px, rgb(var(--n-50)) 6px 12px)' }}
      title={b.reason || 'Bloqueio'}
    >
      <div className="flex items-center gap-1 font-semibold"><Icons.Lock /> <span className="tabular">{timeHHMM(b.startsAt)}–{timeHHMM(b.endsAt)}</span></div>
      <div className="truncate text-slate-600">{b.reason || 'Bloqueado'}</div>
    </div>
  );

  return (
    <div className="w-full min-w-0 text-slate-900">
      <div className="mx-auto w-full space-y-5">

        {/* Cabeçalho */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-slate-900">Agenda</h1>
            {summaryText ? <p className="mt-0.5 text-sm text-slate-600 truncate">{summaryText}</p> : null}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={openBlockForm} className="ui-btn ui-btn-secondary flex-1 sm:flex-none">
              <Icons.Lock />
              <span>Bloquear<span className="hidden sm:inline"> horário</span></span>
            </button>
            <button type="button" onClick={() => openCreateModal()} className="ui-btn ui-btn-primary flex-1 sm:flex-none">
              <Icons.Plus />
              Novo agendamento
            </button>
          </div>
        </div>

        {/* Novo agendamento */}
        <Dialog
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          busy={createLoading}
          size="lg"
          title="Novo agendamento"
          description="Escolha serviço, cliente e horário."
          footer={
            <>
              <button type="button" disabled={createLoading} onClick={() => setCreateOpen(false)} className="ui-btn ui-btn-secondary">Cancelar</button>
              <button type="button" disabled={createLoading} onClick={() => void submitCreate()} className="ui-btn ui-btn-primary">
                {createLoading ? 'Criando…' : 'Criar agendamento'}
              </button>
            </>
          }
        >
          <div className="grid grid-cols-2 md:grid-cols-12 gap-x-3 gap-y-4">
            <div className="col-span-1 md:col-span-4">
              <label className="ui-label" htmlFor="create-date">Data</label>
              <input id="create-date" type="date" value={createDate} onChange={(e) => setCreateDate(e.target.value)} className="ui-field" />
            </div>
            <div className="col-span-1 md:col-span-3">
              <label className="ui-label" htmlFor="create-time">Horário</label>
              <input id="create-time" type="time" step={1800} value={createTime} onChange={(e) => setCreateTime(e.target.value)} className="ui-field tabular" />
            </div>
            <div className="col-span-2 md:col-span-5">
              <label className="ui-label" htmlFor="create-pro">{T.professional}</label>
              <select id="create-pro" value={createProfessionalKey} onChange={(e) => setCreateProfessionalKey(e.target.value)} className="ui-field">
                <option value="">Sem {T.professionalLower} definido</option>
                {professionals.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="col-span-2 md:col-span-12">
              <label className="ui-label" htmlFor="create-service">Serviço</label>
              <select id="create-service" value={createServiceKey} onChange={(e) => setCreateServiceKey(e.target.value)} className="ui-field">
                <option value="">Selecione o serviço</option>
                {createServices.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} · {s.durationMinutes} min</option>
                ))}
              </select>
              {createService && createProfessionalKey && Array.isArray(createService.enabledProfessionalIds) && createService.enabledProfessionalIds.length > 0 && !createService.enabledProfessionalIds.includes(createProfessionalKey) && (
                <p className="ui-hint" style={{ color: 'rgb(var(--st-pending-fg))' }}>Este serviço não está habilitado para o {T.professionalLower} selecionado.</p>
              )}
            </div>

            <div className="col-span-2 md:col-span-12 pt-1">
              <div className="ui-segmented w-full" role="group" aria-label="Cliente">
                <button type="button" aria-pressed={createMode === 'existing'} onClick={() => setCreateMode('existing')} className="flex-1">Cliente cadastrado</button>
                <button type="button" aria-pressed={createMode === 'new'} onClick={() => setCreateMode('new')} className="flex-1">Novo cliente</button>
              </div>
            </div>

            {<AgendaPageCreateClientSearch createMode={createMode} createClientSearch={createClientSearch} setCreateClientSearch={setCreateClientSearch} createExistingClientKey={createExistingClientKey} setCreateExistingClientKey={setCreateExistingClientKey} normalizePhoneDigits={normalizePhoneDigits} createClients={createClients} setCreateCustomerEmail={setCreateCustomerEmail} clientOptions={clientOptions} createNewClient={createNewClient} setCreateNewClient={setCreateNewClient} />}

            <div className="col-span-2 md:col-span-6">
              <label className="ui-label" htmlFor="create-email">E-mail <span className="font-normal text-slate-500">(opcional)</span></label>
              <input
                id="create-email"
                value={createCustomerEmail}
                onChange={(e) => setCreateCustomerEmail(e.target.value)}
                className="ui-field"
                inputMode="email"
                autoComplete="email"
              />
            </div>
            <div className="col-span-2 md:col-span-6">
              <label className="ui-label" htmlFor="create-notes">Observações <span className="font-normal text-slate-500">(opcional)</span></label>
              <input id="create-notes" value={createNotes} onChange={(e) => setCreateNotes(e.target.value)} className="ui-field" />
            </div>

            <fieldset className="col-span-2 md:col-span-12 space-y-3 pt-1">
              <legend className="ui-label">Enviar confirmação</legend>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createSendWhatsappConfirmation}
                  onChange={(e) => setCreateSendWhatsappConfirmation(e.target.checked)}
                  className="mt-0.5 h-5 w-5 rounded border-slate-300 text-brand-600 focus:ring-brand-600"
                />
                <span className="text-sm">
                  <span className="font-medium text-slate-800">WhatsApp</span>
                  <span className="block text-slate-500">Requer o WhatsApp conectado no painel.</span>
                </span>
              </label>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createSendEmailConfirmation}
                  onChange={(e) => setCreateSendEmailConfirmation(e.target.checked)}
                  className="mt-0.5 h-5 w-5 rounded border-slate-300 text-brand-600 focus:ring-brand-600"
                />
                <span className="text-sm">
                  <span className="font-medium text-slate-800">E-mail</span>
                  <span className="block text-slate-500">Só é enviado se o e-mail estiver preenchido.</span>
                </span>
              </label>
            </fieldset>
          </div>
        </Dialog>

        {/* Bloqueio de horário */}
        <AgendaPageBloqueioDeHorario blockFormOpen={blockFormOpen} setBlockFormOpen={setBlockFormOpen} blockSaving={blockSaving} saveBlock={saveBlock} blockDate={blockDate} setBlockDate={setBlockDate} blockStart={blockStart} setBlockStart={setBlockStart} blockEnd={blockEnd} setBlockEnd={setBlockEnd} blockProfessional={blockProfessional} setBlockProfessional={setBlockProfessional} professionals={professionals} blockReason={blockReason} setBlockReason={setBlockReason} />

        {/* Calendário */}
        <section className="rounded-xl border border-slate-200 bg-white w-full min-w-0" aria-label="Calendário">

          {/* Profissionais */}
          <div className="px-3 sm:px-4 pt-3">
            <div className="ui-scroll-x gap-2 pb-3" role="radiogroup" aria-label={T.professionals}>
              {loading ? (
                <div className="flex gap-2" aria-hidden="true">
                  {[0, 1, 2].map((i) => <div key={i} className="h-11 w-40 rounded-lg bg-slate-100 animate-pulse" />)}
                </div>
              ) : professionals.length === 0 ? (
                <p className="text-sm text-slate-600 py-2.5">Nenhum {T.professionalLower} cadastrado.</p>
              ) : (
                [{ id: ALL, name: 'Todos', specialty: 'Toda a equipe', photoUrl: '' } as any, ...professionals].map((p) => {
                  const active = p.id === professionalId;
                  const photo = String(p.photoUrl || '').trim();
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setProfessionalId(p.id)}
                      className={`flex flex-shrink-0 items-center gap-2.5 h-11 pl-1.5 pr-3.5 rounded-lg border text-left transition-colors ${active ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}
                    >
                      <span className="h-8 w-8 rounded-md overflow-hidden flex-shrink-0 bg-slate-100 flex items-center justify-center text-xs font-semibold text-slate-600">
                        {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : p.id === ALL ? '∗' : initials(p.name)}
                      </span>
                      <span className="min-w-0">
                        <span className={`block text-sm leading-tight whitespace-nowrap ${active ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'}`}>{p.name}</span>
                        {p.specialty ? <span className="block text-xs text-slate-500 truncate max-w-[140px]">{p.specialty}</span> : null}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Navegação */}
          <div className="flex flex-wrap items-center gap-2 px-3 sm:px-4 py-2.5 border-y border-slate-200 bg-slate-50">
            <div className="flex items-center gap-1">
              <button type="button" onClick={navPrev} className="ui-btn ui-btn-ghost ui-btn-icon" aria-label="Anterior"><Icons.ChevronLeft /></button>
              <button type="button" onClick={navNext} className="ui-btn ui-btn-ghost ui-btn-icon" aria-label="Próximo"><Icons.ChevronRight /></button>
            </div>
            <div className="text-[15px] font-semibold text-slate-900 tabular min-w-0 mr-auto" aria-live="polite">{navLabel}</div>
            {!isOnToday ? (
              <button type="button" onClick={view === 'month' ? goThisMonth : goThisDay} className="ui-btn ui-btn-secondary ui-btn-sm">Hoje</button>
            ) : null}
            <div className="ui-segmented" role="group" aria-label="Visualização">
              {(['day', 'week', 'month'] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
                  {v === 'month' ? 'Mês' : v === 'week' ? 'Semana' : 'Dia'}
                </button>
              ))}
            </div>
          </div>

          {/* Grade */}
          <div className="relative min-h-[420px] w-full min-w-0">
            {!professionalId ? (
              <div className="flex flex-col items-center justify-center text-center p-10 min-h-[420px]">
                <h3 className="text-base font-semibold text-slate-900">Selecione {T.aSpecialist || `um ${T.professionalLower}`}</h3>
                <p className="mt-1 text-sm text-slate-600">A agenda aparece aqui.</p>
              </div>
            ) : loadingBookings ? (
              <div className="p-4 sm:p-6 space-y-3" role="status" aria-label="Carregando agenda">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="grid grid-cols-[52px_minmax(0,1fr)] gap-3">
                    <div className="h-4 w-10 rounded bg-slate-100 animate-pulse mt-1" />
                    <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
                  </div>
                ))}
              </div>
            ) : (
              <>
                {/* --- Dia --- */}
                {view === 'day' && (
                  <div className="p-3 sm:p-5 max-w-4xl">
                    {dayTimeline.dayOff ? (
                      <div className="ui-alert ui-alert-warning mb-4" role="status">
                        <span>{selectedProfessional?.name} não tem expediente neste dia.</span>
                      </div>
                    ) : null}
                    <ol className="space-y-2">
                      {dayTimeline.rows.map((row, idx) => {
                        if (row.kind === 'off') {
                          return (
                            <li key={`off-${idx}`} className="grid grid-cols-[52px_minmax(0,1fr)] gap-3 items-center">
                              <span className="tabular text-xs text-slate-400">{hhmm(row.start)}</span>
                              <span className="text-xs text-slate-400 border-t border-dashed border-slate-200 pt-1">Fora do expediente até {hhmm(row.end)}</span>
                            </li>
                          );
                        }
                        if (row.kind === 'free') {
                          const slots = freeSlotTimes(row.start, row.end);
                          const past = dayKey < todayKey || (dayKey === todayKey && row.end <= nowMin);
                          return (
                            <li key={`free-${idx}`} className="grid grid-cols-[52px_minmax(0,1fr)] gap-3">
                              <span className={`tabular text-sm pt-2 ${past ? 'text-slate-400' : 'text-slate-500'}`}>{hhmm(row.start)}</span>
                              <div className={`rounded-lg border border-dashed px-3 py-2 ${past ? 'border-slate-200' : 'border-slate-300'}`}>
                                <div className={`text-[13px] ${past ? 'text-slate-400' : 'text-slate-600'}`}>
                                  Livre <span className="tabular">até {hhmm(row.end)}</span>
                                </div>
                                {slots.length > 0 ? (
                                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    {slots.map((t) => (
                                      <button
                                        key={t}
                                        type="button"
                                        onClick={() => openCreateModal({ date: dayKey, time: hhmm(t) })}
                                        className="h-8 px-2.5 rounded-md border border-slate-200 bg-white text-[13px] font-medium tabular text-slate-700 hover:border-brand-600 hover:text-brand-700 hover:bg-brand-50 transition-colors"
                                        aria-label={`Agendar às ${hhmm(t)}`}
                                      >
                                        {hhmm(t)}
                                      </button>
                                    ))}
                                  </div>
                                ) : null}
                              </div>
                            </li>
                          );
                        }
                        if (row.kind === 'block') {
                          return (
                            <li key={row.block.id} className="grid grid-cols-[52px_minmax(0,1fr)] gap-3">
                              <span className="tabular text-sm font-semibold text-slate-700 pt-2.5">{hhmm(row.start)}</span>
                              <div
                                className="rounded-lg border border-slate-200 px-3 py-2.5 flex items-center gap-3"
                                style={{ backgroundImage: 'repeating-linear-gradient(135deg, rgb(var(--n-100)) 0 6px, rgb(var(--n-50)) 6px 12px)' }}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-semibold text-slate-800 flex items-center gap-1.5"><Icons.Lock /> Bloqueado <span className="tabular font-normal text-slate-600">{hhmm(row.start)}–{hhmm(row.end)}</span></div>
                                  {row.block.reason ? <div className="text-[13px] text-slate-600 truncate">{row.block.reason}</div> : null}
                                </div>
                                <button type="button" onClick={() => void removeBlock(row.block.id)} className="ui-btn ui-btn-ghost ui-btn-sm">Remover</button>
                              </div>
                            </li>
                          );
                        }
                        const b = row.booking;
                        const st = statusInfo(b.status);
                        const service = bookingServiceName(b);
                        const isNow = dayKey === todayKey && nowMin >= row.start && nowMin < row.end;
                        return (
                          <li key={b.id} className="grid grid-cols-[52px_minmax(0,1fr)] gap-3">
                            <span className="tabular pt-2.5 leading-tight">
                              <span className="block text-sm font-semibold text-slate-900">{hhmm(row.start)}</span>
                              <span className="block text-xs text-slate-500">{hhmm(row.end)}</span>
                            </span>
                            <div
                              className={`rounded-lg border bg-white border-l-[3px] px-3 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5 ${isNow ? 'border-brand-600' : 'border-slate-200'}`}
                              style={{ borderLeftColor: toneVar(b.status) }}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="text-[15px] font-semibold text-slate-900 truncate">{b.customerName || 'Cliente'}</span>
                                  {isNow ? <span className="text-xs font-semibold text-brand-700">Agora</span> : null}
                                </div>
                                <div className="text-[13px] text-slate-600 truncate">
                                  {[service, `${row.end - row.start} min`, proLabel(b), b.phone].filter(Boolean).join(' · ')}
                                </div>
                                {b.notes ? <div className="mt-1 text-[13px] text-slate-500 line-clamp-2">{b.notes}</div> : null}
                              </div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`ui-status ${st.cls}`}>{st.label}</span>
                                <BookingActions b={b} />
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>

                    {dayTimeline.cancelled.length > 0 ? (
                      <details className="mt-5 group">
                        <summary className="cursor-pointer select-none text-sm font-medium text-slate-600 hover:text-slate-900 w-fit">
                          {dayTimeline.cancelled.length === 1 ? '1 cancelado' : `${dayTimeline.cancelled.length} cancelados`}
                        </summary>
                        <ul className="mt-2 divide-y divide-slate-100 border-y border-slate-100">
                          {dayTimeline.cancelled.map((b) => (
                            <li key={b.id} className="py-2 flex items-center gap-3 text-sm text-slate-500">
                              <span className="tabular w-12">{timeHHMM(b.startsAt)}</span>
                              <span className="line-through truncate">{b.customerName || b.phone || 'Cliente'}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </div>
                )}

                {/* --- Semana --- */}
                {view === 'week' && (
                  <>
                    <AgendaPageSection week={week} bookingByDay={bookingByDay} blockByDay={blockByDay} todayKey={todayKey} handleDropToDate={handleDropToDate} goToDay={goToDay} BlockChip={BlockChip} BookingChip={BookingChip} />

                    <div className="md:hidden divide-y divide-slate-200">
                      {week.days.map((d) => {
                        const list = bookingByDay.get(d.key) || [];
                        const blocksList = blockByDay.get(d.key) || [];
                        const isToday = d.key === todayKey;
                        return (
                          <div key={d.key} className="px-3 py-3">
                            <button type="button" onClick={() => goToDay(d.date)} className="flex items-baseline gap-2 min-h-[32px]">
                              <span className={`text-sm font-semibold ${isToday ? 'text-brand-700' : 'text-slate-900'}`}>{dayLabel(d.date)}</span>
                              {isToday ? <span className="text-xs text-brand-700">Hoje</span> : null}
                            </button>
                            {list.length === 0 && blocksList.length === 0 ? (
                              <p className="text-[13px] text-slate-500">Sem agendamentos</p>
                            ) : (
                              <div className="mt-1.5 grid grid-cols-1 gap-1.5">
                                {blocksList.map((b) => <BlockChip key={b.id} b={b} />)}
                                {list.map((b) => <BookingChip key={b.id} b={b} />)}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* --- Mês --- */}
                {view === 'month' && (
                  <div className="w-full">
                    <div className="grid grid-cols-7 border-b border-slate-200">
                      {WEEKDAYS.map((w) => (
                        <div key={w} className="py-2 text-center text-xs font-medium text-slate-500">{w}</div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7">
                      {month.days.map((d) => {
                        const dk = d.key;
                        const list = (bookingByDay.get(dk) || []);
                        const activeList = list.filter((b) => !isCancelledStatus(b.status));
                        const blocksList = blockByDay.get(dk) || [];
                        const isToday = dk === todayKey;
                        const shown = activeList.slice(0, 3);
                        const more = activeList.length - shown.length;

                        return (
                          <div
                            key={dk}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              const bookingId = e.dataTransfer.getData('text/plain');
                              handleDropToDate(dk, bookingId);
                            }}
                            className={`min-w-0 border-b border-r border-slate-100 [&:nth-child(7n)]:border-r-0 ${d.inMonth ? '' : 'bg-slate-50'}`}
                          >
                            {/* celular: dia compacto com contagem */}
                            <button
                              type="button"
                              onClick={() => goToDay(d.date)}
                              className="md:hidden w-full h-14 flex flex-col items-center justify-center gap-1"
                              aria-label={`${dayLabel(d.date)}: ${activeList.length} agendamentos`}
                            >
                              <span className={`tabular text-sm h-7 w-7 flex items-center justify-center rounded-full ${isToday ? 'bg-brand-600 text-brand-on font-semibold' : d.inMonth ? 'text-slate-900' : 'text-slate-400'}`}>
                                {d.date.getDate()}
                              </span>
                              <span className="h-1.5 flex gap-0.5" aria-hidden="true">
                                {activeList.slice(0, 3).map((b) => <span key={b.id} className="h-1.5 w-1.5 rounded-full" style={{ background: toneVar(b.status) }} />)}
                              </span>
                            </button>

                            {/* desktop */}
                            <div className="hidden md:block min-h-[112px] p-1.5">
                              <div className="flex items-center justify-between mb-1">
                                <button
                                  type="button"
                                  onClick={() => goToDay(d.date)}
                                  className={`tabular text-[13px] h-6 min-w-6 px-1.5 rounded-md ${isToday ? 'bg-brand-600 text-brand-on font-semibold' : d.inMonth ? 'text-slate-800 hover:bg-slate-100' : 'text-slate-400 hover:bg-slate-100'}`}
                                  aria-label={`Abrir ${dayLabel(d.date)}`}
                                >
                                  {d.date.getDate()}
                                </button>
                                {blocksList.length > 0 ? <span className="text-slate-400" title="Possui bloqueio"><Icons.Lock /></span> : null}
                              </div>
                              <div className="space-y-1">
                                {shown.map((b) => <BookingChip key={b.id} b={b} dense />)}
                                {more > 0 ? (
                                  <button type="button" onClick={() => goToDay(d.date)} className="w-full text-left px-1 text-xs font-medium text-slate-500 hover:text-slate-900">
                                    + {more} {more === 1 ? 'outro' : 'outros'}
                                  </button>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default AgendaPage;
