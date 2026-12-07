/*
 * Which build this is, for logs and error reports from the browser and the
 * server alike. Set by `vite.config.ts` from Vercel's commit, or the local
 * checkout's; `unknown` when neither was there.
 */

const defined: unknown = import.meta.env.VITE_BUILD_COMMIT

export const buildCommit = typeof defined === 'string' && defined !== '' ? defined : 'unknown'
