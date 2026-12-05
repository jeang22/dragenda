

export type MarketingMediaAttachment = {
  url: string;
  filename?: string;
  originalName?: string;
  mimetype?: string;
  size?: number;
};
export type AgendaReactivationAudienceItem = {
  phoneNorm: string;
  phone: string;
  name: string | null;
  lastAt: Date;
  daysInactive: number;
};
