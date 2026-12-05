

// Em modo cluster do PM2, cada worker tem seu proprio NODE_APP_INSTANCE (0, 1, 2...).
// Cron, outbox worker e auto-reconnect do WhatsApp sao coisas que so podem rodar UMA
// vez (senao duplica lembrete, cobranca, evento de fila etc.) — entao so a instancia
// 0 roda. Em fork mode (hoje) NODE_APP_INSTANCE e '0' ou nem existe, entao nada muda.
export const pm2InstanceId = String(process.env.NODE_APP_INSTANCE ?? '0').trim();
export const isSecondaryClusterInstance = pm2InstanceId !== '0';
export const disableSchedulers =
  String(process.env.DISABLE_SCHEDULERS || '').trim().toLowerCase() === 'true' || isSecondaryClusterInstance;
