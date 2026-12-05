import { z } from 'zod';

export const ledgerCreateSchema = z
  .object({
    date: z.string().trim().min(1).max(40),
    type: z.enum(['income', 'expense']),
    amount: z.number().finite().positive().max(1_000_000_000),
    description: z.string().trim().min(1).max(300),
    category: z.string().trim().max(80).optional(),
    recurrence: z
      .object({
        mode: z.enum(['single', 'monthly', 'installments']),
        count: z.number().int().min(1).max(60).optional(),
        amountMode: z.enum(['per', 'total']).optional(),
      })
      .optional(),
  })
  .strict();
export const ledgerUpdateSchema = ledgerCreateSchema.partial().strict();
