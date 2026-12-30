// All settings come from environment variables, and are checked ONCE here.
// If something important is missing, the server refuses to start.
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),

  // The running app uses the pooled URL. Migrations use the direct one.
  DATABASE_URL: z.string().min(1),
  DATABASE_URL_POOLED: z.string().optional(),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_MINUTES: z.coerce.number().default(15),
  REFRESH_TOKEN_DAYS: z.coerce.number().default(7),

  // Staff can give udhaar up to this amount in one bill. Above it, the owner must save it.
  STAFF_UDHAAR_LIMIT_RUPEES: z.coerce.number().default(5000),
});

// An empty line in .env (LLM_API_KEY=) means "not set".
export function readConfig(env = process.env) {
  const filled = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));
  const result = envSchema.safeParse(filled);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Your .env has a problem:\n${problems.join('\n')}`);
  }
  return result.data;
}

export const config = readConfig();
