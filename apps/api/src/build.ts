/*
 * What the API's build compiles in (`scripts/build.mjs`), read here and
 * nowhere else: the commit it was made from, the migrations it expects, and
 * whether it is a development build. Run without the build (Drizzle Kit
 * reading the schema), none of it is defined.
 */

type Build = { commit: string; migrations: string[]; development: boolean }

declare const __BUILD__: Build | undefined

const defined: Build | undefined = typeof __BUILD__ === 'undefined' ? undefined : __BUILD__

/** The commit of this build: from Vercel's variable, else `git`. */
export const buildCommit = defined === undefined || defined.commit === '' ? 'unknown' : defined.commit

/** The migrations this build expects, oldest first (`migrations.ts`). */
export const buildMigrations: readonly string[] = defined?.migrations ?? []

/**
 * A development build (`pnpm --filter @repo/api build:development`): only it
 * writes emailed links to the log (`email.ts`). A production build never does,
 * whatever is set.
 */
export const developmentBuild = defined?.development === true
