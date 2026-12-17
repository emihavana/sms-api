import { z } from 'zod';

export const signupSchema = z.object({
  name: z.string().trim().min(1, 'name is required').max(100),
  email: z.string().trim().email('email must be valid').max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(12, 'password must be at least 12 characters').max(128),
  code: z.string().optional(),
  accept: z.literal(true),
});
