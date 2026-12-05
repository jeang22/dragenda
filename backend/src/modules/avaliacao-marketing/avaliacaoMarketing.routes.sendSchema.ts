import { z } from 'zod';

export const mediaAttachmentSchema = z
  .object({
    url: z.string().trim().min(1).max(2000),
    filename: z.string().trim().max(500).optional(),
    originalName: z.string().trim().max(500).optional(),
    mimetype: z.string().trim().max(200).optional(),
    size: z.number().int().nonnegative().optional(),
  })
  .strict();
export const sendSchema = z.object({
  channel: z.enum(['whatsapp', 'email']),
  campaignId: z.string().uuid().optional(),
  recipients: z
    .array(
      z
        .object({
          contactId: z.string().uuid().optional(),
          phone: z.string().trim().max(40).optional(),
          email: z.string().trim().max(200).optional(),
          name: z.string().trim().max(200).optional(),
        })
        .strict()
    )
    .min(1)
    .max(500),
  message: z.string().trim().min(1).max(4000),
  subject: z.string().trim().min(1).max(200).optional(),
  publicLink: z.string().trim().max(800).optional(),
  attachments: z.array(mediaAttachmentSchema).max(5).optional(),
});
export const campaignCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    channel: z.enum(['email', 'whatsapp']),
    subject: z.string().trim().min(1).max(200).optional(),
    messageText: z.string().trim().min(1).max(4000),
    publicLink: z.string().trim().max(800).optional(),
    attachments: z.array(mediaAttachmentSchema).max(5).optional(),
    waMessageKind: z.enum(['text', 'template']).optional(),
    waTemplateName: z.string().trim().max(200).optional(),
    waTemplateLang: z.string().trim().max(20).optional(),
    waTemplateVars: z.any().optional(),
    filters: z.any().optional(),
    status: z.enum(['draft', 'active', 'paused', 'archived']).optional(),
  })
  .strict();
