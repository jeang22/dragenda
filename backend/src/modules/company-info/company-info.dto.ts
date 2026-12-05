import { z } from 'zod';

// Schema de upsert alinhado com o que o painel envia em Configurações
export const upsertCompanyInfoSchema = z.object({
  nome: z.string().min(1, 'Nome da empresa é obrigatório'),
  cnpj: z.string().optional(),
  endereco: z.string().optional(),
  cidade: z.string().optional(),
  estado: z.string().optional(),
  cep: z.string().optional(),
  telefone: z.string().optional(),
  // Permite string vazia ou email válido
  email: z.union([z.string().email('Email inválido'), z.literal('')]).optional(),
  // Permite string vazia ou URL válida
  site: z.union([z.string().url('URL inválida'), z.literal('')]).optional(),

  // Personalização (logo pode ser vazia ou qualquer string de URL salva pelo painel)
  logo: z.string().optional(),
  corPrimaria: z.string().optional(),
  corSecundaria: z.string().optional(),
  corDestaque: z.string().optional(),
  panelTheme: z.enum(['dark', 'light']).optional(),

  // Notificações
  emailNotificacoes: z.boolean().optional(),

  // Integrações
  googleCalendarId: z.string().optional(),

  // Conteúdo institucional
  titulo: z.string().optional(),
  descricao: z.string().optional(),
  redesSociais: z.record(z.string(), z.string()).optional(),
  fotos: z.array(z.string().url()).optional(),
});

export type UpsertCompanyInfoDTO = z.infer<typeof upsertCompanyInfoSchema>;
