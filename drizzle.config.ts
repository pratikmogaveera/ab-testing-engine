import { defineConfig } from 'drizzle-kit';

const config = defineConfig({
  dialect: 'postgresql',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ||
      'postgresql://root:root@localhost:5432/ab_engine',
  },
  schema: './src/db/schema.ts',
  out: './drizzle',
});

export default config;
