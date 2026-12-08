import { defineConfig } from 'drizzle-kit'

/*
 * Drizzle Kit only generates and checks migration files here (`pnpm
 * db:generate`, `pnpm db:check`): it is never given a database. Applying them
 * is `scripts/migrate.mjs`, the one migrator of every environment.
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: ['./src/schema.ts', './src/auth-schema.ts', './src/typed-schema.ts'],
  out: './migrations',
})
