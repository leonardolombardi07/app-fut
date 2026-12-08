import { execFileSync } from 'node:child_process'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact, { reactCompilerPreset } from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'
import { messagesByArea } from './vite/messages-by-area.ts'
import { serverBytes } from './vite/server-bytes.ts'

/**
 * The tables are left out of React Compiler: their cells read state through
 * TanStack Table's methods on objects that keep their identity
 * (`column.getIsSorted()`), which the compiler would cache and show stale.
 */
const compiler = reactCompilerPreset()
compiler.rolldown.filter = {
  ...compiler.rolldown.filter,
  id: { exclude: [/[\\/](attribute-table|stats-table|data-table)[\\/]/] },
}

/** Read by `src/lib/build.ts`. */
function commitOf(): string {
  const vercel = process.env.VERCEL_GIT_COMMIT_SHA
  if (vercel !== undefined && vercel !== '') return vercel.slice(0, 12)
  try {
    return execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

/**
 * The API's address for a build that is told it (`API_URL`, a preview's own
 * API): written into the Vercel function's environment, where the forward
 * reads it (`src/lib/api-link/forward.ts`). A deployment whose API is fixed
 * (production) takes it from the project's variables instead.
 */
function vercelFunctionEnvironment(): Record<string, string> {
  const api = process.env.API_URL
  return api === undefined || api === '' ? {} : { API_URL: api }
}

/**
 * Where the web app's Vercel functions run: beside the API's (`gru1`, written
 * by `apps/api/scripts/build.mjs`) and its database, so a forwarded call
 * crosses no ocean. In the build, not a dashboard setting someone must remember.
 */
const vercelRegions = ['gru1']

export default defineConfig({
  server: { port: 3000 },
  define: {
    'import.meta.env.VITE_BUILD_COMMIT': JSON.stringify(commitOf()),
  },
  resolve: { tsconfigPaths: true },
  /* The map's worker is an ES module that imports a shared chunk. */
  worker: { format: 'es' },
  plugins: [
    tailwindcss(),
    tanstackStart(),
    nitro({
      vercel: {
        functions: { environment: vercelFunctionEnvironment(), regions: vercelRegions },
      },
    }),
    // The React plugin must come after the Start plugin.
    viteReact(),
    babel({ presets: [compiler] }),
    messagesByArea(),
    serverBytes(),
  ],
})
