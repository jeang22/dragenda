

export type PlanRow = {
  id: string;
  name: string;
  segment?: string;
  validity?: string;
  validityPrice?: string | null;
  monthlyPrice?: string;
  annualPrice?: string | null;
  modules?: any;
};
export type PublicPlansResponse = {
  success: boolean;
  product: string;
  segment: string;
  plans: PlanRow[];
  message?: string;
};
export type PublicSignupResponse = {
  success: boolean;
  companyId?: string;
  planId?: string;
  loginPath?: string;
  trialEndsAt?: string | null;
  message?: string;
};
export type CompanyIdAvailabilityResponse = {
  success: boolean;
  companyId?: string;
  available?: boolean;
  message?: string;
};
