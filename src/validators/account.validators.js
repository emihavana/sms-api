import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('email must be valid').max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(1, 'password is required').max(128),
});

export const createInstanceSchema = z.object({
  name: z.string().trim().min(1, 'name is required').max(100),
});

export const claimInstanceSchema = z.object({
  apiKey: z.string().min(1, 'apiKey is required').max(200),
});
