

 // Usa o cliente que acessa /api/*

/**
 * Hook para gerenciar totens
 * Fornece operações CRUD e status de totens
 */

export interface Totem {
  id: string;
  slug?: string; // totem1, totem2, ou customizado pelo cliente
  name: string;
  location: string;
  status: 'online' | 'offline' | 'maintenance';
  lastUpdate: Date;
  companyId: string;
  deviceId?: string;
  activationCode?: string;
  config?: TotemConfig;
  pages?: TotemPage[];
}
export interface TotemConfig {
  id: string;
  totemId: string;
  theme: {
    primaryColor: string;
    secondaryColor: string;
    backgroundColor: string;
    fontFamily: string;
  };
  logo?: string;
  backgroundImage?: string;
  backgroundVideo?: string;
  idleTimeout: number; // segundos
  showClock: boolean;
  showWeather: boolean;
}
export interface TotemPage {
  id: string;
  totemId: string;
  type: string;
  title: string;
  order: number;
  active: boolean;
  icon?: string;
  config: PageConfig;
}
export interface PageConfig {
  // Configuração específica de cada tipo de página
  backgroundColor?: string;
  backgroundImage?: string;
  textColor?: string;
  content?: string;
  mediaUrl?: string;
  autoplay?: boolean;
  duration?: number; // para slides
  formFields?: FormField[];
  paymentTypes?: PaymentType[];
}
export interface FormField {
  id: string;
  label: string;
  type: 'text' | 'email' | 'phone' | 'textarea' | 'checkbox';
  required: boolean;
  placeholder?: string;
}
export interface PaymentType {
  id: string;
  name: string;
  description: string;
  suggestedAmounts?: number[];
  allowCustomAmount: boolean;
  icon?: string;
}
export type UseTotemsOptions = {
  franchiseId?: string;
};
