// Set by `vite.config.ts`, for the browser and the server alike.

const defined: unknown = import.meta.env.VITE_BUILD_COMMIT

export const buildCommit = typeof defined === 'string' && defined !== '' ? defined : 'unknown'
