import { z } from 'zod';

export const signupSchema = z.object({
  name: z.string().trim().min(1, 'name is required').max(100),
  code: z.string().optional(),
  accept: z.literal(true),
});
