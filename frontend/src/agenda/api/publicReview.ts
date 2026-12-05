import apiClient from '@/services/apiClient';

export type AgendaPublicReviewRequest = {
  companyId: string;
  campaignId?: string | null;
  bookingId?: string | null;
  inviteToken?: string | null;
  origin?: string | null;
  ratingMode: 'emoji_1_5' | 'nps_0_10' | 'text';
  ratingValue: number;
  identity?: { name?: string | null; whatsapp?: string | null; email?: string | null } | null;
  answers?: Array<{
    questionId: string;
    type: 'nps_0_10' | 'emoji_1_5' | 'text' | 'choice_multi';
    prompt: string;
    valueNumber?: number | null;
    valueText?: string | null;
    valueOptions?: string[] | null;
  }> | null;
  comment?: string | null;
};

export type AgendaPublicReviewResponse = {
  success: true;
  reviewId: string;
  googleReviewUrl?: string | null;
};

export type AgendaPublicCampaignConfig = {
  campaignId: string | null;
  name?: string | null;
  askServiceProfessional: boolean;
  askService?: boolean;
  askProfessional?: boolean;
  googleReview: { enabled: boolean; minScore: number; placeId?: string; url?: string };
  questions?: {
    main: string;
    service: string;
    professional: string;
  };
  invite?: { token: string; valid: boolean; used: boolean };
};

export type AgendaPublicBookingContext = {
  bookingId: string;
  service: { key: string; name: string } | null;
  professional: { key: string; name: string } | null;
  startsAt?: string;
  invite?: { token: string; valid: boolean; used: boolean };
};

export type AgendaPublicInviteStatus = {
  valid: boolean;
  used: boolean;
  bookingId?: string | null;
  campaignId?: string | null;
  usedAt?: string | null;
};

export async function submitAgendaPublicReview(
  req: AgendaPublicReviewRequest
): Promise<AgendaPublicReviewResponse> {
  const companyId = String(req.companyId || '').trim();
  if (!companyId) throw new Error('CompanyId inválido');

  const campaignId = req.campaignId != null ? String(req.campaignId).trim() : '';
  const bookingId = req.bookingId != null ? String(req.bookingId).trim() : '';
  const inviteToken = req.inviteToken != null ? String(req.inviteToken).trim() : '';
  const origin = req.origin != null ? String(req.origin).trim() : '';

  const response = await apiClient.post(
    `/api/public/company/${encodeURIComponent(companyId)}/avaliacao/reviews`,
    {
      ...(campaignId ? { campaignId } : null),
      ...(bookingId ? { bookingId } : null),
      ...(inviteToken ? { inviteToken } : null),
      origin: origin || 'agenda_public_link',
      ratingMode: req.ratingMode,
      ratingValue: req.ratingValue,
      identity: req.identity ?? null,
      answers: Array.isArray(req.answers) && req.answers.length ? req.answers : null,
      comment: req.comment ?? null,
    }
  );

  return response.data as AgendaPublicReviewResponse;
}

export async function fetchAgendaCampaignConfig(params: {
  companyId: string;
  campaignId?: string | null;
  inviteToken?: string | null;
}): Promise<AgendaPublicCampaignConfig> {
  const companyId = String(params.companyId || '').trim();
  if (!companyId) throw new Error('CompanyId inválido');
  const campaignId = params.campaignId != null ? String(params.campaignId).trim() : '';
  const inviteToken = params.inviteToken != null ? String(params.inviteToken).trim() : '';

  const response = await apiClient.get(
    `/api/public/company/${encodeURIComponent(companyId)}/avaliacao/campaign`,
    {
      params: {
        ...(campaignId ? { campaignId } : {}),
        ...(inviteToken ? { token: inviteToken } : {}),
      },
    }
  );

  return response.data as AgendaPublicCampaignConfig;
}

export async function fetchAgendaBookingContext(params: {
  companyId: string;
  bookingId: string;
  inviteToken?: string | null;
}): Promise<AgendaPublicBookingContext> {
  const companyId = String(params.companyId || '').trim();
  if (!companyId) throw new Error('CompanyId inválido');
  const bookingId = String(params.bookingId || '').trim();
  if (!bookingId) throw new Error('bookingId inválido');
  const inviteToken = params.inviteToken != null ? String(params.inviteToken).trim() : '';

  const response = await apiClient.get(
    `/api/public/company/${encodeURIComponent(companyId)}/avaliacao/context`,
    {
      params: {
        bookingId,
        ...(inviteToken ? { token: inviteToken } : {}),
      },
    }
  );

  return response.data as AgendaPublicBookingContext;
}

export async function fetchAgendaInviteStatus(params: { companyId: string; token: string }): Promise<AgendaPublicInviteStatus> {
  const companyId = String(params.companyId || '').trim();
  if (!companyId) throw new Error('CompanyId inválido');
  const token = String(params.token || '').trim();
  if (!token) throw new Error('token inválido');

  const response = await apiClient.get(
    `/api/public/company/${encodeURIComponent(companyId)}/avaliacao/invite`,
    { params: { token } }
  );
  return response.data as AgendaPublicInviteStatus;
}
