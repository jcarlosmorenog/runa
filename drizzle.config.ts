import { defineConfig } from 'drizzle-kit';

// `pnpm db:generate` after changing the schema: writes drizzle/ and the bundled migrations.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/infrastructure/db/schema.ts',
  out: './drizzle',
});
