export function totemBootstrapKey(totemId: string) {
  return `totem:bootstrap:${String(totemId).trim()}`;
}

export function companyBootstrapIndexKey(companyId: string) {
  return `totem:bootstrap:company:${String(companyId).trim()}`;
}

export function totemConfigKey(totemId: string) {
  return `totem:config:${String(totemId).trim()}`;
}

export function totemVarejoCatalogKey(companyId: string) {
  return `totem:varejo:catalog:company:${String(companyId).trim()}`;
}

export function igrejaAnnouncementsPublicKey(companyId: string) {
  return `igreja:announcements:public:${String(companyId).trim()}`;
}

export function igrejaSchedulePublicKey(companyId: string) {
  return `igreja:schedule:public:${String(companyId).trim()}`;
}

export function igrejaEventsPublicKey(companyId: string) {
  return `igreja:events:public:${String(companyId).trim()}`;
}

export function reportsKey(parts: Array<string | number | null | undefined>) {
  const safe = parts
    .map((p) => String(p ?? '').trim())
    .filter(Boolean)
    .map((p) => p.replace(/\s+/g, '_'));
  return `reports:${safe.join(':')}`;
}
