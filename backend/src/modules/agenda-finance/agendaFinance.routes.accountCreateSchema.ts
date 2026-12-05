import { z } from 'zod';

export const accountCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    amount: z.number().finite().positive().max(1_000_000_000),
    category: z.string().trim().max(80).optional(),
    active: z.boolean().optional(),
    dayOfMonth: z.number().int().min(1).max(31).optional(),
  })
  .strict();
export const accountUpdateSchema = accountCreateSchema.partial().strict();
