import { z } from 'zod';

export const loginSchema = z.object({
  password: z.string().min(1, 'password is required').max(200),
});

export const createInstanceSchema = z.object({
  name: z.string().trim().min(1, 'name is required').max(100),
  // Optional. It becomes a folder name, so only safe characters.
  id: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{1,32}$/, 'only letters, numbers, - and _ (max 32)')
    .optional(),
});

// An empty string clears the webhook
export const updateInstanceSchema = z.object({
  webhookUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === '' || /^https?:\/\/\S+$/i.test(v), 'must be empty or start with http:// or https://'),
});