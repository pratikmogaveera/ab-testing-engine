import { z } from 'zod';

export const envSchema = z.object({
  DATABASE_URL: z.string(),
  REDIS_URL: z.string(),
  PORT: z.coerce.number().int().default(3000),
});

export type Env = z.infer<typeof envSchema>;
