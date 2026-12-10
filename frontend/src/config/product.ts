/**
 * Identidade do produto. O Studio Time atende vários tipos de negócio (perfis);
 * valores de marca ficam aqui para facilitar ajustes e white-label.
 */
export const PRODUCT = {
  slug: 'agenda',
  name: 'Studio Time',
  /** Módulo usado no login do backend: POST /api/agenda/auth/login */
  backendModule: 'agenda',
  /** Rota base do painel */
  basePath: '/painel',
  loginPath: '/login',
  signupPath: '/criar-conta',
  theme: {
    headline: 'Agendamentos sem fricção.',
    description: 'Agenda, clientes, equipe, WhatsApp e site de reservas em um só lugar.',
    logo: '/favicon.png',
    accent: 'text-indigo-600',
    isPremium: false,
  },
} as const;

/** Chaves usadas no branding opcional servido por GET /api/public/module-login */
export const BRANDING_KEYS = ['agenda', 'default'] as const;

/** Perfis oferecidos no cadastro (chave = `product` aceito por POST /api/public/signup). */
export const SIGNUP_PROFILES = [
  { key: 'barber', label: 'Barbearia', hint: 'Barbeiros, cortes e barba' },
  { key: 'studio', label: 'Studio / Salão', hint: 'Estética, beleza e bem-estar' },
  { key: 'tatuagem', label: 'Tatuagem', hint: 'Estúdios e tatuadores' },
  { key: 'agenda', label: 'Outro serviço', hint: 'Clínicas, consultórios e demais serviços' },
] as const;
