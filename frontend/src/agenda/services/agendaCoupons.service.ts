import { apiCall } from '@/utils/api';

export type AgendaCoupon = {
  id: string;
  code: string;
  kind: 'PERCENT' | string;
  percent: number;
  maxRedemptions: number | null;
  active: boolean;
  used: number;
  source?: string;
  campaignId?: string | null;
  reviewId?: string | null;
  inviteToken?: string | null;
  boundPhoneSuffix?: string | null;
  createdAt: string;
};

export async function listAgendaCoupons() {
  return apiCall<{ success: boolean; coupons: AgendaCoupon[] }>({
    endpoint: `/agenda/coupons`,
    method: 'GET',
  });
}

export async function createAgendaCoupon(params: {
  code?: string | null;
  percent: number;
  maxRedemptions?: number | null;
  active?: boolean;
  source?: 'manual' | 'campaign' | null;
  campaignId?: string | null;
}) {
  return apiCall<{ success: boolean; coupon: AgendaCoupon }>({
    endpoint: `/agenda/coupons`,
    method: 'POST',
    data: params,
  });
}

export async function updateAgendaCoupon(id: string, params: { active?: boolean; maxRedemptions?: number | null }) {
  return apiCall<{ success: boolean; coupon: AgendaCoupon }>({
    endpoint: `/agenda/coupons/${encodeURIComponent(id)}`,
    method: 'PATCH',
    data: params,
  });
}

export type CouponAfterReviewConfig = {
  enabled: boolean;
  percent: number;
};

export async function getCouponAfterReviewConfig() {
  return apiCall<{ success: boolean; config: CouponAfterReviewConfig; updatedAt: string | null }>({
    endpoint: `/agenda/coupon-after-review`,
    method: 'GET',
  });
}

export async function saveCouponAfterReviewConfig(config: CouponAfterReviewConfig) {
  return apiCall<{ success: boolean; config: CouponAfterReviewConfig; updatedAt: string | null }>({
    endpoint: `/agenda/coupon-after-review`,
    method: 'PUT',
    data: config,
  });
}
