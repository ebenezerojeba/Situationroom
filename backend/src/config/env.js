import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  DEMO_MODE: z
    .string()
    .optional()
    .transform((v) => v === undefined || v === 'true'),
  // Bootstrap Super Admin, created on start only if no account with this email exists.
  ADMIN_EMAIL: z.string().trim().email().optional().or(z.literal('').transform(() => undefined)),
  ADMIN_NAME: z.string().trim().min(3).max(120).optional().or(z.literal('').transform(() => undefined)),
  ADMIN_PASSWORD: z
    .string()
    .min(12, 'ADMIN_PASSWORD must be at least 12 characters')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  // Seeds demonstration data on boot when none exists (useful on hosts without a shell). Requires DEMO_MODE.
  SEED_DEMO_ON_START: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('\n[config] Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  console.error('  Copy backend/.env.example to backend/.env and fill in the values.\n');
  process.exit(1);
}

const env = parsed.data;
if (env.NODE_ENV === 'production' && env.MONGODB_URI === 'memory') {
  console.error('[config] MONGODB_URI=memory is not permitted in production.');
  process.exit(1);
}

if (env.ADMIN_EMAIL && !env.ADMIN_PASSWORD) {
  console.error('[config] ADMIN_EMAIL is set but ADMIN_PASSWORD is missing.');
  process.exit(1);
}

env.CLIENT_ORIGINS = env.CLIENT_URL.split(',').map((s) => s.trim()).filter(Boolean);
export default env;
