

export type ServiceMode = 'appointments' | 'walkin';
export type ServiceSettings = { mode: ServiceMode; pausedProfessionalKeys: string[] };
export type Ctx = {
  services: Map<string, any>;
  pros: any[];
  settings: ServiceSettings;
};
// ---------- painel (fila do dia) ----------

export type BoardOptions = {
  /** Diz se o profissional está dentro do expediente agora. */
  isOpen: (professionalKey: string) => Promise<boolean>;
  /** Serviço escolhido: usado para prever a espera de quem vai entrar. */
  serviceKey?: string | null;
};
