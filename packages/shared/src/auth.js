import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'));
// bcrypt reads only the first 72 bytes, so a longer password would give false safety.
const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .refine((p) => new TextEncoder().encode(p).length <= 72, 'Password is too long');

export const signupSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  shopName: z.string().trim().min(1, 'Enter your shop name').max(80),
  city: z.string().trim().max(60).optional(),
  email,
  password,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(200),
});

export const staffSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(80),
  email,
  password,
});
