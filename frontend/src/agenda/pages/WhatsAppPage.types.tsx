

// --- Tipos ---

export type WhatsAppStatus = {
  provider?: 'baileys' | 'official';
  connected: boolean;
  connection?: string;
  phone?: string;
  qrAvailable?: boolean;
  lastError?: string;
  runtimeState?: 'connected' | 'reconnecting' | 'qr_pending' | 'disconnected' | 'auth_failed' | 'connecting';
  outboxPending?: number;
};
