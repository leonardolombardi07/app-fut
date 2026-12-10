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
export const buildCommit =
  defined === undefined || defined.commit === '' ? 'unknown' : defined.commit

/** Where this build runs, for every log line and report: `local` off Vercel. */
export function deployment(): {
  commit: string
  deployment: string | undefined
  region: string | undefined
  environment: string
} {
  const env = process.env
  /* Set but empty for a deployment made from a build on another machine: then the build knows. */
  const vercelCommit = env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12)
  return {
    commit: vercelCommit === undefined || vercelCommit === '' ? buildCommit : vercelCommit,
    deployment: env.VERCEL_DEPLOYMENT_ID,
    region: env.VERCEL_REGION,
    environment: env.VERCEL_ENV ?? 'local',
  }
}

/** The migrations this build expects, oldest first (`migrations.ts`). */
export const buildMigrations: readonly string[] = defined?.migrations ?? []

/**
 * A development build (`pnpm --filter @repo/api build:development`): only it
 * writes emailed links to the log (`email.ts`). A production build never does,
 * whatever is set.
 */
export const developmentBuild = defined?.development === true
