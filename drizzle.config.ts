import {defineConfig} from 'drizzle-kit';
import {syncDotenvWithSystemSecrets} from './LilyAi/envSecrets.ts';

syncDotenvWithSystemSecrets();

export default defineConfig({
  schema: './LilyAi/Database/schema.ts',
  out: './LilyAi/Database/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url:
      process.env.DATABASE_URL_UNPOOLED?.trim() ||
      process.env.DATABASE_URL?.trim() ||
      '',
  },
});
