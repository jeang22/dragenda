

export type AttendanceServiceLine = {
  serviceKey: string;
  name: string;
  unitPrice: number;
  quantity: number;
};
export type AttendanceProductLine = {
  productId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  barberCommissionMode?: 'percent' | 'fixed';
  barberCommissionPercent?: number;
  barberCommissionFixedValue?: number;
};
export type AttendanceRecord = {
  id: string;
  status: 'open' | 'closed';
  bookingId: string;
  phone: string | null;
  customerName: string | null;
  scheduledAt: string | null;
  startedAt: string;
  endedAt: string | null;

  baseService: AttendanceServiceLine | null;
  professionalKey: string | null;

  extraServices: AttendanceServiceLine[];
  extraProducts: AttendanceProductLine[];
  total: number;

  metadata?: {
    discount?: {
      couponCode: string;
      discountPercent: number | null;
      discountAmount: number;
      totalBeforeDiscount: number;
      /** 'loyalty' quando o atendimento usou a recompensa do cartão fidelidade. */
      type?: 'coupon' | 'loyalty';
      loyaltyDiscountAmount?: number;
      couponDiscountAmount?: number;
      rewardServiceKey?: string;
      stampsUsed?: number;
    } | null;
  };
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
