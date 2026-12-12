import { z } from 'zod';

const to = z.string().trim().min(1, 'to is required');

export const sendTextSchema = z.object({
  to,
  message: z.string().min(1, 'message is required').max(4096, 'message is too long (max 4096)'),
});

export const sendMediaSchema = z
  .object({
    to,
    type: z.enum(['image', 'video', 'audio', 'document']),
    url: z.string().trim().optional(),
    base64: z.string().optional(),
    caption: z.string().max(1024).optional(),
    fileName: z.string().max(200).optional(),
    mimetype: z.string().max(100).optional(),
  })
  // Exactly one source: url OR base64
  .refine((d) => Boolean(d.url) !== Boolean(d.base64), {
    message: 'Provide either url or base64 (not both)',
  });

export const checkNumberSchema = z.object({
  number: z.string().trim().min(1, 'number is required'),
});