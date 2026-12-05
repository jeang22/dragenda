

export interface CreateTotemDTO {
  name: string;
  slug?: string; // totem1, totem2 ou customizado
  location: string;
  deviceId?: string;
  activationCode?: string;
  status?: 'online' | 'offline' | 'maintenance';
  orientation?: 'portrait' | 'landscape';
  companyId: string;
  actor?: {
    userId?: string;
    userName?: string;
    role?: string;
    ip?: string;
  };
}
export type TotemListScope = {
  companyId: string;
  ownerUserId?: string;
  role?: string;
};
export interface UpdateTotemDTO {
  name?: string;
  slug?: string;
  location?: string;
  deviceId?: string;
  activationCode?: string;
  status?: 'online' | 'offline' | 'maintenance';
  orientation?: 'portrait' | 'landscape';
}
export type MidiasPricingModel = 'COMBO' | 'AVULSO' | 'TRIAL';
