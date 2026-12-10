/**
 * Perfis do Studio Time.
 *
 * O perfil de uma empresa é o `segment` dela no backend (agenda | barbearia | studio).
 * Toda a lógica de agendamento é compartilhada; o perfil só muda:
 *  - nomenclatura (barbeiro × profissional, barbearia × estúdio × empresa);
 *  - tema visual (classe CSS de escopo);
 *  - conteúdo inicial (textos e fotos padrão do site público);
 *  - pequenos recursos opcionais (feature flags).
 */

export type AgendaProfileKey = 'agenda' | 'barbearia' | 'studio' | 'tatuagem';

export type AgendaTerms = {
  /** Nome do tipo de negócio: "Estúdio", "Barbearia", "Empresa" */
  business: string;
  businessLower: string;
  /** Com artigo e preposição ("do estúdio", "da barbearia") */
  ofBusiness: string;
  inBusiness: string;
  ourBusiness: string;
  theBusiness: string;
  toBusiness: string;
  professional: string;
  professionalLower: string;
  professionals: string;
  professionalsLower: string;
  /** "do barbeiro", "do profissional" */
  ofProfessional: string;
  /** Nome padrão exibido enquanto a empresa não definiu o próprio */
  fallbackBrand: string;
  /** Exemplo para placeholders de nome do negócio */
  exampleBusinessName: string;
  /** Rótulos de menu que variam por perfil */
  menuDashboard: string;
  menuAgenda: string;
  menuServices: string;
  menuProfessionals: string;
  menuClients: string;
  menuTeam: string;
  /** Termos da página pública (concordância de gênero por perfil) */
  specialistLower: string;
  specialists: string;
  ourSpecialists: string;
  aSpecialist: string;
  theSpecialist: string;
  selectedSpecialist: string;
  anySpecialist: string;
};

export type AgendaPublicPagePreset = {
  heroBadge: string;
  heroSubtitle: string;
  aboutTitle: string;
  highlights: Array<{ title: string; description: string }>;
  teamDescription: string;
  locationDescription: string;
  /** Título do topo do site (a empresa pode sobrescrever em Site de Agendamento) */
  heroTitle: string;
  heroHighlight: string;
  /** Foto de fundo padrão do topo; vazio = sem foto */
  heroImage: string;
  /** Como o site chama o que é agendado */
  servicesLabel: string;
  serviceWord: string;
  serviceWords: string;
  footerText: string;
  /** Textos da área do cliente (concordância) */
  clientArea: string;
  welcomeBack: string;
  welcomeSpace: string;
  newHere: string;
  clientId: string;
};

export type AgendaSitePreset = {
  aboutTitle: string;
  aboutDescription: string;
  highlights: Array<{ title: string; description: string }>;
  galleryAltPrefix: string;
  galleryUrls: string[];
  /** Slug de exemplo para o endereço público */
  exampleSlug: string;
};

export type AgendaProfileFeatures = {
  /** Follow-up automático do bot de WhatsApp 15 min após o primeiro contato sem agendamento */
  botFollowUp15m: boolean;
  /** Comissão do profissional na venda de produtos do estoque (cadastro do produto) */
  stockProductCommission: boolean;
};

export type AgendaProfile = {
  key: AgendaProfileKey;
  label: string;
  /** Classe CSS de escopo do tema (definida em theme.css) */
  themeClass: string;
  /** Prefixo usado nas chaves de localStorage do painel */
  storagePrefix: string;
  terms: AgendaTerms;
  site: AgendaSitePreset;
  publicPage: AgendaPublicPagePreset;
  features: AgendaProfileFeatures;
};

const STUDIO_GALLERY = [
  'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?q=80&w=800&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1527799820374-dcf8d9d4a388?q=80&w=600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1519415943484-9fa1873496d4?q=80&w=600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1526045478516-99145907023c?q=80&w=600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1515378791036-0648a3ef77b2?q=80&w=600&auto=format&fit=crop',
];

const BARBER_GALLERY = [
  'https://images.unsplash.com/photo-1599351431202-1e0f0137899a?q=80&w=800&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1512690459411-b9245aed614b?q=80&w=600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?q=80&w=600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1502823403499-6ccfcf4fb453?q=80&w=600&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1621605815971-fbc98d665033?q=80&w=600&auto=format&fit=crop',
];

export const PROFILES: Record<AgendaProfileKey, AgendaProfile> = {
  studio: {
    key: 'studio',
    label: 'Studio',
    themeClass: 'studio-theme',
    storagePrefix: 'studio',
    terms: {
      business: 'Estúdio',
      businessLower: 'estúdio',
      ofBusiness: 'do estúdio',
      inBusiness: 'no estúdio',
      ourBusiness: 'nosso estúdio',
      theBusiness: 'o estúdio',
      toBusiness: 'ao estúdio',
      professional: 'Profissional',
      professionalLower: 'profissional',
      professionals: 'Profissionais',
      professionalsLower: 'profissionais',
      ofProfessional: 'do profissional',
      fallbackBrand: 'Studio',
      exampleBusinessName: 'Studio Aurora',
      menuDashboard: 'Painel do Studio',
      menuAgenda: 'Agenda',
      menuServices: 'Serviços',
      menuProfessionals: 'Profissionais',
      menuClients: 'Clientes',
      menuTeam: 'Equipe',
      specialistLower: 'especialista',
      specialists: 'Especialistas',
      ourSpecialists: 'Nossas Especialistas',
      aSpecialist: 'uma especialista',
      theSpecialist: 'a especialista',
      selectedSpecialist: 'Especialista selecionada',
      anySpecialist: 'qualquer especialista',
    },
    site: {
      aboutTitle: 'O Estúdio',
      aboutDescription: 'Beleza, bem-estar e um atendimento feito para você se sentir incrível.',
      highlights: [
        { title: 'Beleza com Técnica', description: 'Profissionais experientes e cuidadosos, com foco no seu estilo e no seu conforto.' },
        { title: 'Ambiente Minimalista', description: 'Um espaço clean e acolhedor, pensado para leveza e uma experiência premium.' },
        { title: 'Cuidados Premium', description: 'Detalhes que fazem diferença: preparação, finalização e indicações personalizadas.' },
      ],
      galleryAltPrefix: 'Estúdio',
      galleryUrls: STUDIO_GALLERY,
      exampleSlug: 'studio-aurora',
    },
    publicPage: {
      heroBadge: 'Sinta-se Única',
      heroSubtitle: 'Escolha o serviço ideal, a especialista de sua confiança e o melhor momento para cuidar de você.',
      aboutTitle: 'Beleza e Bem-estar',
      highlights: [
        { title: 'Estética Avançada', description: 'Procedimentos modernos e profissionais altamente capacitadas para realçar sua beleza natural.' },
        { title: 'Ambiente Acolhedor', description: 'Desfrute de um chá ou café especial em nosso espaço preparado para o seu relaxamento.' },
        { title: 'Cuidado Premium', description: 'Utilizamos apenas produtos de excelência e técnicas exclusivas para um resultado impecável.' },
      ],
      teamDescription: 'Especialistas capacitadas para realçar sua melhor versão com técnicas atualizadas.',
      locationDescription: 'Criamos um ambiente acolhedor, moderno e sofisticado para que seu momento de autocuidado seja inesquecível.',
      heroTitle: 'Seu momento de cuidado, no seu horário.',
      heroHighlight: 'no seu horário.',
      heroImage: 'https://images.unsplash.com/photo-1600948836101-f9ffda59d250?q=80&w=2000&auto=format&fit=crop',
      servicesLabel: 'Procedimentos',
      serviceWord: 'procedimento',
      serviceWords: 'procedimentos',
      footerText: 'Nosso propósito é cuidar de você, promovendo beleza, autoestima e momentos de puro bem-estar.',
      clientArea: 'Área da Cliente',
      welcomeBack: 'Bem-vinda de volta',
      welcomeSpace: 'Bem-vinda ao seu espaço.',
      newHere: 'Sou nova aqui',
      clientId: 'Identificação da Cliente',
    },
    features: { botFollowUp15m: true, stockProductCommission: false },
  },

  tatuagem: {
    key: 'tatuagem',
    label: 'Tattoo',
    themeClass: 'barber-theme',
    storagePrefix: 'tattoo',
    terms: {
      business: 'Estúdio',
      businessLower: 'estúdio',
      ofBusiness: 'do estúdio',
      inBusiness: 'no estúdio',
      ourBusiness: 'nosso estúdio',
      theBusiness: 'o estúdio',
      toBusiness: 'ao estúdio',
      professional: 'Tatuador',
      professionalLower: 'tatuador',
      professionals: 'Tatuadores',
      professionalsLower: 'tatuadores',
      ofProfessional: 'do tatuador',
      fallbackBrand: 'Estúdio de Tattoo',
      exampleBusinessName: 'Black Ink Tattoo',
      menuDashboard: 'Painel do Estúdio',
      menuAgenda: 'Agenda',
      menuServices: 'Serviços',
      menuProfessionals: 'Tatuadores',
      menuClients: 'Clientes',
      menuTeam: 'Equipe',
      specialistLower: 'tatuador',
      specialists: 'Tatuadores',
      ourSpecialists: 'Nossos Tatuadores',
      aSpecialist: 'um tatuador',
      theSpecialist: 'o tatuador',
      selectedSpecialist: 'Tatuador selecionado',
      anySpecialist: 'qualquer tatuador',
    },
    site: {
      aboutTitle: 'O Estúdio',
      aboutDescription: 'Tatuagem autoral, com biossegurança e atendimento com hora marcada.',
      highlights: [
        { title: 'Arte Autoral', description: 'Cada projeto é desenhado para você, do traço fino ao fechamento.' },
        { title: 'Biossegurança', description: 'Material descartável e esterilização em todas as sessões.' },
        { title: 'Orçamento sem Surpresa', description: 'Valor, duração e número de sessões combinados antes de começar.' },
      ],
      galleryAltPrefix: 'Tatuagem',
      galleryUrls: [],
      exampleSlug: 'black-ink',
    },
    publicPage: {
      heroBadge: 'Sua Próxima Tattoo',
      heroSubtitle: 'Escolha o serviço, o tatuador e o melhor horário.',
      aboutTitle: 'Arte na Pele',
      highlights: [
        { title: 'Arte Autoral', description: 'Cada projeto é desenhado para você, do traço fino ao fechamento.' },
        { title: 'Biossegurança', description: 'Material descartável e esterilização em todas as sessões.' },
        { title: 'Cuidados Pós-sessão', description: 'Orientação de cicatrização e retoque quando necessário.' },
      ],
      teamDescription: 'Tatuadores com estilos próprios para tirar a sua ideia do papel.',
      locationDescription: 'Um estúdio preparado para sessões com conforto e segurança.',
      heroTitle: 'Sua ideia na pele, com hora marcada.',
      heroHighlight: 'com hora marcada.',
      // CC0 (flickr 16058781110, brenkee); o estúdio troca em Site de Agendamento.
      heroImage: 'https://live.staticflickr.com/7548/16058781110_029032b185_b.jpg',
      servicesLabel: 'Serviços',
      serviceWord: 'serviço',
      serviceWords: 'serviços',
      footerText: 'Tatuagem autoral, com cuidado do primeiro traço à cicatrização.',
      clientArea: 'Área do Cliente',
      welcomeBack: 'Bem-vindo de volta',
      welcomeSpace: 'Bem-vindo ao seu espaço.',
      newHere: 'Sou novo aqui',
      clientId: 'Identificação do Cliente',
    },
    features: { botFollowUp15m: true, stockProductCommission: false },
  },

  barbearia: {
    key: 'barbearia',
    label: 'Barbearia',
    themeClass: 'barber-theme',
    storagePrefix: 'barber',
    terms: {
      business: 'Barbearia',
      businessLower: 'barbearia',
      ofBusiness: 'da barbearia',
      inBusiness: 'na barbearia',
      ourBusiness: 'nossa barbearia',
      theBusiness: 'a barbearia',
      toBusiness: 'à barbearia',
      professional: 'Barbeiro',
      professionalLower: 'barbeiro',
      professionals: 'Barbeiros',
      professionalsLower: 'barbeiros',
      ofProfessional: 'do barbeiro',
      fallbackBrand: 'Barbearia',
      exampleBusinessName: 'Barbearia Navalha & Cia',
      menuDashboard: 'Painel da Barbearia',
      menuAgenda: 'Agenda da Barbearia',
      menuServices: 'Serviços da Barbearia',
      menuProfessionals: 'Barbeiros',
      menuClients: 'Clientes',
      menuTeam: 'Equipe',
      specialistLower: 'barbeiro',
      specialists: 'Barbeiros',
      ourSpecialists: 'Nossos Barbeiros',
      aSpecialist: 'um barbeiro',
      theSpecialist: 'o barbeiro',
      selectedSpecialist: 'Barbeiro selecionado',
      anySpecialist: 'qualquer barbeiro',
    },
    site: {
      aboutTitle: 'A Barbearia',
      aboutDescription: 'Tradição, precisão e um ambiente feito para você relaxar.',
      highlights: [
        { title: 'Corte Preciso', description: 'Profissionais experientes com tesoura e máquina, focados no seu melhor estilo.' },
        { title: 'Ambiente Clássico', description: 'Um espaço pensado para conforto, conversa boa e aquele atendimento de primeira.' },
        { title: 'Toalha Quente', description: 'Barboterapia completa para uma pele perfeita e sem irritações.' },
      ],
      galleryAltPrefix: 'Corte',
      galleryUrls: BARBER_GALLERY,
      exampleSlug: 'minha-barbearia',
    },
    publicPage: {
      heroBadge: 'Estilo na Régua',
      heroSubtitle: 'Escolha o serviço, o barbeiro de sua confiança e o melhor horário para sair com o visual em dia.',
      aboutTitle: 'Tradição e Estilo',
      highlights: [
        { title: 'Corte Preciso', description: 'Barbeiros experientes com tesoura e máquina, focados no seu melhor estilo.' },
        { title: 'Ambiente Clássico', description: 'Um espaço pensado para conforto, conversa boa e aquele atendimento de primeira.' },
        { title: 'Toalha Quente', description: 'Barboterapia completa para uma pele perfeita e sem irritações.' },
      ],
      teamDescription: 'Barbeiros experientes, prontos para deixar seu visual em dia com técnica e precisão.',
      locationDescription: 'Um ambiente clássico e descontraído, pensado para você relaxar enquanto cuida do visual.',
      heroTitle: 'Seu visual em dia, sem fila.',
      heroHighlight: 'sem fila.',
      heroImage: 'https://images.unsplash.com/photo-1621605815971-fbc98d665033?q=80&w=2000&auto=format&fit=crop',
      servicesLabel: 'Serviços',
      serviceWord: 'serviço',
      serviceWords: 'serviços',
      footerText: 'Corte preciso, barba bem feita e um atendimento que respeita o seu tempo.',
      clientArea: 'Área do Cliente',
      welcomeBack: 'Bem-vindo de volta',
      welcomeSpace: 'Bem-vindo ao seu espaço.',
      newHere: 'Sou novo aqui',
      clientId: 'Identificação do Cliente',
    },
    features: { botFollowUp15m: true, stockProductCommission: true },
  },

  agenda: {
    key: 'agenda',
    label: 'Agenda',
    themeClass: 'agenda-theme',
    storagePrefix: 'agenda',
    terms: {
      business: 'Empresa',
      businessLower: 'empresa',
      ofBusiness: 'da empresa',
      inBusiness: 'na empresa',
      ourBusiness: 'nossa empresa',
      theBusiness: 'a empresa',
      toBusiness: 'à empresa',
      professional: 'Profissional',
      professionalLower: 'profissional',
      professionals: 'Profissionais',
      professionalsLower: 'profissionais',
      ofProfessional: 'do profissional',
      fallbackBrand: 'Agenda',
      exampleBusinessName: 'Clínica Sorriso & Vida',
      menuDashboard: 'Dashboard',
      menuAgenda: 'Agenda',
      menuServices: 'Serviços',
      menuProfessionals: 'Profissionais',
      menuClients: 'Clientes',
      menuTeam: 'Equipe',
      specialistLower: 'profissional',
      specialists: 'Profissionais',
      ourSpecialists: 'Nossos Profissionais',
      aSpecialist: 'um profissional',
      theSpecialist: 'o profissional',
      selectedSpecialist: 'Profissional selecionado',
      anySpecialist: 'qualquer profissional',
    },
    site: {
      aboutTitle: 'Sobre nós',
      aboutDescription: 'Atendimento de qualidade, com hora marcada e profissionais dedicados a você.',
      highlights: [
        { title: 'Atendimento Dedicado', description: 'Profissionais experientes e atenciosos em cada etapa do atendimento.' },
        { title: 'Agendamento Fácil', description: 'Escolha o serviço, o profissional e o melhor horário em poucos cliques.' },
        { title: 'Ambiente Acolhedor', description: 'Um espaço pensado para o seu conforto e tranquilidade.' },
      ],
      galleryAltPrefix: 'Foto',
      galleryUrls: STUDIO_GALLERY,
      exampleSlug: 'minha-empresa',
    },
    publicPage: {
      heroBadge: 'Agende Online',
      heroSubtitle: 'Escolha o serviço, o profissional e o melhor horário para ser atendido sem espera.',
      aboutTitle: 'Atendimento de Qualidade',
      highlights: [
        { title: 'Atendimento Dedicado', description: 'Profissionais experientes e atenciosos em cada etapa do atendimento.' },
        { title: 'Agendamento Fácil', description: 'Escolha o serviço, o profissional e o melhor horário em poucos cliques.' },
        { title: 'Ambiente Acolhedor', description: 'Um espaço pensado para o seu conforto e tranquilidade.' },
      ],
      teamDescription: 'Profissionais dedicados a oferecer o melhor atendimento para você.',
      locationDescription: 'Um espaço acolhedor e organizado para receber você com todo o conforto.',
      heroTitle: 'Agende seu horário com facilidade.',
      heroHighlight: 'facilidade.',
      heroImage: '',
      servicesLabel: 'Serviços',
      serviceWord: 'serviço',
      serviceWords: 'serviços',
      footerText: 'Atendimento com hora marcada, feito com atenção e sem espera.',
      clientArea: 'Área do Cliente',
      welcomeBack: 'Bem-vindo de volta',
      welcomeSpace: 'Bem-vindo ao seu espaço.',
      newHere: 'Sou novo aqui',
      clientId: 'Identificação do Cliente',
    },
    features: { botFollowUp15m: false, stockProductCommission: false },
  },
};

export function resolveProfileKey(segment: unknown): AgendaProfileKey {
  const s = String(segment || '').trim().toLowerCase();
  if (s === 'barbearia' || s === 'barber') return 'barbearia';
  if (s === 'studio') return 'studio';
  if (s === 'tatuagem') return 'tatuagem';
  return 'agenda';
}
