

// --- Types & Constants ---

export type MarketingTabId = 'stats' | 'reactivation' | 'custom' | 'history' | 'coupons';
export type MarketingCampaign = {
  id: string;
  name: string;
  channel: 'whatsapp' | 'email' | string;
  status: 'draft' | 'active' | 'paused' | 'archived' | string;
  messageText: string;
  publicLink?: string | null;
  createdAt: string;
  stats?: {
    total: number;
    pending: number;
    sending: number;
    sent: number;
    failed: number;
    skipped: number;
  };
};
export type CampaignTemplate = {
  label: string;
  value: string;
  message: string;
};
