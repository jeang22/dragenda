

// --- Utilitários de Lógica ---

export type SuggestedPalette = {
  primary: string;
  secondary: string;
  accent: string;
} | null;
// --- Tipagens e Componentes de UI ---

export type ConfigTab = 'geral' | 'personalizacao' | 'notificacoes' | 'smtp' | 'r2' | 'ia';
export type SmtpCompanyConfig = {
  host: string;
  port: string;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
};
export type R2CompanyConfig = {
  accountId: string;
  bucket: string;
  endpoint: string;
  publicBaseUrl: string;
  accessKeyId: string;
  secretAccessKey: string;
};
export type GroqCompanyConfig = {
  enabled: boolean;
  apiKeysText: string;
};
export interface IgrejaConfig {
  nome: string;
  cnpj: string;
  endereco: string;
  cidade: string;
  estado: string;
  cep: string;
  telefone: string;
  email: string;
  site?: string;
  logo?: string;
  corPrimaria: string;
  corSecundaria: string;
  corDestaque: string;
  emailNotificacoes: boolean;
  emailDoacoes: boolean;
  emailOracoes: boolean;
  googleCalendarId?: string;
}
export type ConfiguracoesPageCopy = {
  entityLabel: string;
  panelStoragePrefix: string;
};
