

export type BillingStatusResponse = {
  success: boolean;
  company?: { id: string; name: string; segment: string };
  plan?: { id: string; name: string; validity: string; monthlyPrice: any; annualPrice?: any; validityPrice?: any } | null;
  coupon?: {
    couponId: string;
    code: string;
    percent: number;
    appliesTo?: string | null;
    reservedAt?: string | null;
  } | null;
  billing?: {
    status: string | null;
    trialEndsAt: string | null;
    activeUntil: string | null;
    pendingPlanId?: string | null;
    trialOk: boolean;
    activeOk: boolean;
    accessOk: boolean;
    daysToExpire?: number | null;
    daysToTrialEnd?: number | null;
    overdueDays?: number;
    willLockAt?: string | null;
  };
  lastTransaction?: any;
  pendingPayment?: {
    provider: string;
    status: string;
    paymentId?: string;
    transactionId?: string;
    amount?: number;
    qrCodeBase64?: string;
    pixCopyPaste?: string;
    pixExpiresAt?: string;
    checkoutUrl?: string;
  } | null;
  subscription?: {
    provider: string;
    mpPreapprovalId?: string;
    status?: string;
    planId?: string;
    createdAt?: string;
    cancelledAt?: string;
    transactionId?: string;
  } | null;
  message?: string;
};
export type PlansResponse = {
  success: boolean;
  segment?: string;
  plans?: Array<{ id: string; name: string; validity: string; monthlyPrice: any; annualPrice?: any; validityPrice?: any; modules?: any }>;
  message?: string;
};
export type CheckoutResponse = {
  success: boolean;
  transactionId?: string;
  reused?: boolean;
  baseAmount?: number;
  discount?: {
    couponId: string;
    code: string;
    percent: number;
    baseAmount: number;
    discountValue: number;
    finalAmount: number;
  } | null;
  plan?: { id: string; name: string; validity: string; amount: number };
  payment?: {
    provider: string;
    paymentId: string;
    status: string;
    qrCodeBase64?: string;
    pixCopyPaste?: string;
    pixExpiresAt?: string;
    checkoutUrl?: string;
  };
  message?: string;
};
export type ApplyCouponResponse = {
  success: boolean;
  applied?: boolean;
  activated?: boolean;
  activeUntil?: string;
  coupon?: { code: string; percent: number; appliesTo: string };
  message?: string;
};
export type MpPublicKeyResponse = { success: boolean; publicKey?: string | null; message?: string };
