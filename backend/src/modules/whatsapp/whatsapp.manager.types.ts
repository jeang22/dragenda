

/**
 * Tipagens de Conexão
 */
export type ConnectionState = {
  connection?: string;
  lastDisconnect?: unknown;
  qr?: string;
};
export type WhatsAppRuntimeStatus = {
  connected: boolean;
  connection?: string;
  runtimeState?: 'connected' | 'reconnecting' | 'qr_pending' | 'disconnected' | 'auth_failed' | 'connecting';
  phone?: string;
  qrAvailable: boolean;
  lastError?: string;
  memory: {
    rssMB: number;
    heapUsedMB: number;
    heapTotalMB: number;
  };
};
