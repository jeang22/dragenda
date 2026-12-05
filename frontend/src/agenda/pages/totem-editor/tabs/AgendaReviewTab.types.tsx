

// --- Types & Logic (Mantidos 100%) ---

export type AgendaReviewSettings = {
  rateCompany: boolean;
  rateProfessional: boolean;
  rateService: boolean;
  sendCoupon: boolean;
  couponCode: string;
  customQuestions: AgendaCustomQuestion[];
};
export type AgendaCustomQuestionType = 'nps_0_10' | 'text';
export type AgendaCustomQuestion = {
  id: string;
  type: AgendaCustomQuestionType;
  prompt: string;
  required?: boolean;
  conditional?: {
    enabled?: boolean;
    lte?: number;
    followUpPrompt?: string;
  };
};
