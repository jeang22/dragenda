

export type AgendaReviewsDashboardStats = {
  avgRating: number | null;
  total: number;
  redirectedToGoogle: number;
  critical: number;
};
export type AgendaReviewsDashboardRecent = {
  id: string;
  customerName: string | null;
  rating: number;
  comment: string | null;
  isGoogle: boolean;
  createdAt: string;
  serviceName: string | null;
  professionalName: string | null;
};
export type AgendaReviewsDashboardInsight = null | {
  professionalId: string;
  professionalName: string | null;
  conversionPercent: number;
  totalReviews: number;
  redirectedToGoogle: number;
};
export type AgendaReviewsDashboardResponse = {
  success: true;
  rangeDays: number;
  stats: AgendaReviewsDashboardStats;
  distributionPercent: Record<1 | 2 | 3 | 4 | 5, number>;
  recent: AgendaReviewsDashboardRecent[];
  insight: AgendaReviewsDashboardInsight;
};
export type AgendaReviewFormQuestions = {
  main: string;
  service: string;
  professional: string;
};
export type AgendaReviewCampaignReviewForm = {
  askServiceProfessional: boolean;
  askService?: boolean;
  askProfessional?: boolean;
  googleReview: { enabled: boolean; minScore: number; placeId?: string; url?: string };
  questions: AgendaReviewFormQuestions;
};
export type AgendaReviewCampaign = {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  reviewForm: AgendaReviewCampaignReviewForm;
};
export type AgendaReviewCampaignActiveResponse = {
  success: true;
  campaign: AgendaReviewCampaign | null;
};
