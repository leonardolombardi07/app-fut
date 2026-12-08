import { buildCommit } from '@/lib/build'

/*
 * One JSON line on stdout per thing worth finding later, the shape the API
 * writes (`writeLine` in `apps/api`), so both read the same in Vercel's logs.
 * Server code only, for what goes wrong between the web app and the API.
 */

type LineValue = string | number | boolean | null | undefined

export function logLine(fields: Record<string, LineValue>): void {
  process.stdout.write(
    `${JSON.stringify({ time: new Date().toISOString(), app: 'web', commit: buildCommit, ...fields })}\n`,
  )
}

/** What was thrown, in a few words: never the object itself, which may hold anything. */
export function reasonOf(error: unknown): string {
  if (error instanceof Error) {
    const cause = error.cause instanceof Error ? `: ${error.cause.message}` : ''
    return `${error.name}: ${error.message}${cause}`.slice(0, 300)
  }
  return String(error).slice(0, 300)
}
