import { apiCall } from '@/utils/api';

export type AgendaBooking = {
  id: string;
  phone: string;
  customerName: string | null;
  startsAt: string;
  serviceKey: string | null;
  professionalKey: string | null;
  status?: string | null;
  notes: string | null;
  createdAt: string;
  /** Duração própria do agendamento (sessão de orçamento). */
  durationMinutes?: number | null;
  serviceLabel?: string | null;
};

export type AttendanceServiceLineInput = { serviceKey: string; quantity: number };
export type AttendanceProductLineInput = { productId: string; quantity: number };

export type AgendaAttendance = {
  id: string;
  status: 'open' | 'closed';
  bookingId: string;
  phone: string | null;
  customerName: string | null;
  scheduledAt: string | null;
  startedAt: string;
  endedAt: string | null;

  baseService: { serviceKey: string; name: string; unitPrice: number; quantity: number } | null;
  professionalKey: string | null;

  extraServices: Array<{ serviceKey: string; name: string; unitPrice: number; quantity: number }>;
  extraProducts: Array<{ productId: string; name: string; unitPrice: number; quantity: number }>;
  total: number;

  metadata?: {
    discount?: {
      couponCode: string;
      discountPercent: number | null;
      discountAmount: number;
      totalBeforeDiscount: number;
    } | null;
  };
};

export type AgendaCouponValidateResponse = {
  success: boolean;
  valid: boolean;
  reason?: 'phone_mismatch' | string;
  message?: string;
  coupon?: {
    id: string;
    code: string;
    kind: 'PERCENT' | string;
    percent: number;
    maxRedemptions: number | null;
    used: number;
  };
  discount: number | null;
};

export type AgendaBlock = {
  id: string;
  startsAt: string;
  endsAt: string;
  professionalKey: string | null;
  reason: string | null;
  createdAt: string;
  createdBy?: string | null;
};

export async function getAgendaBookings(dateYYYYMMDD?: string) {
  const qp = dateYYYYMMDD ? `?date=${encodeURIComponent(dateYYYYMMDD)}` : '';
  return apiCall<{ success: boolean; date: string; bookings: AgendaBooking[] }>({
    endpoint: `/agenda/bookings${qp}`,
    method: 'GET',
  });
}

export async function getAgendaBookingsRange(params: {
  start: string;
  end: string;
  professionalKey?: string | null;
  includeCancelled?: boolean;
}) {
  const start = String(params.start || '').trim();
  const end = String(params.end || '').trim();
  const professionalKey = String(params.professionalKey || '').trim();
  const includeCancelled = params.includeCancelled ? '1' : '';
  const qp = `?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}${professionalKey ? `&professionalKey=${encodeURIComponent(professionalKey)}` : ''}${includeCancelled ? `&includeCancelled=${encodeURIComponent(includeCancelled)}` : ''}`;
  return apiCall<{ success: boolean; start: string; end: string; professionalKey: string | null; bookings: AgendaBooking[] }>({
    endpoint: `/agenda/bookings/range${qp}`,
    method: 'GET',
  });
}

export async function rescheduleAgendaBooking(params: { bookingId: string; startsAt: string; professionalKey?: string | null }) {
  const bookingId = String(params.bookingId || '').trim();
  return apiCall<{ success: boolean; booking: AgendaBooking }>({
    endpoint: `/agenda/bookings/${encodeURIComponent(bookingId)}`,
    method: 'PATCH',
    data: {
      startsAt: params.startsAt,
      professionalKey: params.professionalKey ?? null,
    },
  });
}

export async function createAgendaBookingAdmin(params: {
  phone: string;
  customerEmail?: string | null;
  startsAt: string;
  serviceKey?: string | null;
  professionalKey?: string | null;
  customerName?: string | null;
  notes?: string | null;
  confirm?: boolean;
  sendWhatsappConfirmation?: boolean;
  sendEmailConfirmation?: boolean;
}) {
  return apiCall<{
    success: boolean;
    bookingId: string;
    booking: AgendaBooking | null;
    message?: string;
    notifications?: {
      whatsappSent: boolean;
      whatsappReason?: string;
      emailSent: boolean;
      emailReason?: string;
    } | null;
  }>({
    endpoint: `/agenda/bookings`,
    method: 'POST',
    data: {
      phone: params.phone,
      customerEmail: params.customerEmail ?? null,
      startsAt: params.startsAt,
      serviceKey: params.serviceKey ?? null,
      professionalKey: params.professionalKey ?? null,
      customerName: params.customerName ?? null,
      notes: params.notes ?? null,
      confirm: params.confirm ?? true,
      sendWhatsappConfirmation: params.sendWhatsappConfirmation ?? true,
      sendEmailConfirmation: params.sendEmailConfirmation ?? true,
    },
  });
}

export async function cancelAgendaBookingAdmin(params: { bookingId: string; reason?: string | null }) {
  const bookingId = String(params.bookingId || '').trim();
  return apiCall<{ success: boolean; bookingId: string; status: string; message?: string }>({
    endpoint: `/agenda/bookings/${encodeURIComponent(bookingId)}/cancel`,
    method: 'POST',
    data: {
      reason: params.reason ?? null,
    },
  });
}

export async function getAgendaBlocks() {
  return apiCall<{ success: boolean; blocks: AgendaBlock[] }>({
    endpoint: `/agenda/blocks`,
    method: 'GET',
  });
}

export async function createAgendaBlock(params: {
  startsAt: string;
  endsAt: string;
  professionalKey?: string | null;
  reason?: string | null;
}) {
  return apiCall<{ success: boolean; block: AgendaBlock }>({
    endpoint: `/agenda/blocks`,
    method: 'POST',
    data: {
      startsAt: params.startsAt,
      endsAt: params.endsAt,
      professionalKey: params.professionalKey ?? null,
      reason: params.reason ?? null,
    },
  });
}

export async function deleteAgendaBlock(blockId: string) {
  const id = String(blockId || '').trim();
  return apiCall<{ success: boolean; removed: number }>({
    endpoint: `/agenda/blocks/${encodeURIComponent(id)}`,
    method: 'DELETE',
  });
}

export async function getAgendaAttendances() {
  return apiCall<{ success: boolean; attendances: AgendaAttendance[] }>({
    endpoint: `/agenda/attendances`,
    method: 'GET',
  });
}

export async function startAgendaAttendance(bookingId: string) {
  return apiCall<{ success: boolean; attendance: AgendaAttendance }>({
    endpoint: `/agenda/attendances/start`,
    method: 'POST',
    data: { bookingId },
  });
}

export async function finishAgendaAttendance(params: {
  attendanceId: string;
  baseServiceKey?: string | null;
  couponCode?: string | null;
  forceCouponPhoneMismatch?: boolean;
  useLoyaltyReward?: boolean;
  extraServices: AttendanceServiceLineInput[];
  extraProducts: AttendanceProductLineInput[];
}) {
  return apiCall<{ success: boolean; attendance: AgendaAttendance }>({
    endpoint: `/agenda/attendances/finish`,
    method: 'POST',
    data: params,
  });
}

export async function validateAgendaCoupon(params: { code: string; total?: number | null; phone?: string | null }) {
  return apiCall<AgendaCouponValidateResponse>({
    endpoint: `/agenda/coupons/validate`,
    method: 'POST',
    data: params,
  });
}
