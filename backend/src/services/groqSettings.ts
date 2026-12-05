import { z } from 'zod';

// Configuração de chaves/modelos Groq (por empresa ou global).
export const groqSettingsSchema = z.object({
  enabled: z.boolean().optional().default(true),
  apiKeys: z.array(z.string().trim().min(10)).max(50).optional().default([]),
  models: z.array(z.string().trim().min(1)).max(20).optional().default([]),
  defaultModel: z.string().trim().min(1).optional(),
  rotation: z.enum(['stable_hash', 'random']).optional().default('stable_hash'),
});

export type GroqSettings = z.infer<typeof groqSettingsSchema>;
