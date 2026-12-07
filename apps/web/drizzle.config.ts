import { defineConfig } from 'drizzle-kit'

/*
 * Drizzle Kit only generates and checks migration files here (`pnpm
 * db:generate`, `pnpm db:check`): it is never given a database. Applying them
 * is `scripts/migrate.mjs`, the one migrator of every environment.
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: ['./src/lib/server/schema.ts', './src/lib/server/auth-schema.ts'],
  out: './migrations',
})
