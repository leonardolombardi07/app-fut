import { execFileSync } from 'node:child_process'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact, { reactCompilerPreset } from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig, loadEnv } from 'vite'
import { messagesByArea } from './vite/messages-by-area.ts'
import { offlineWorker, shellOutput } from './vite/offline-worker.ts'
import { serverBytes } from './vite/server-bytes.ts'
import { sourceMaps } from './vite/source-maps.ts'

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

/**
 * `public`, as Nitro copies it into the deployment. Its seed folders and the
 * mock server's worker serve only the prototype, and the seed photos are the
 * real group's: a build that talks to the real API (`VITE_PROTOTYPE=0`) leaves
 * them out, so no one reaches them by guessing the address. The dev server
 * serves `public` whole.
 */
function publicFiles(mode: string): { dir: string; ignore?: string[] } {
  if (loadEnv(mode, process.cwd(), 'VITE_').VITE_PROTOTYPE !== '0') return { dir: 'public' }
  return {
    dir: 'public',
    ignore: ['**/mockServiceWorker.js', '**/seed-photos/**', '**/seed-media/**'],
  }
}

/* Computed once: the browser's commit and the release its source maps are sent under are one value. */
const commit = commitOf()

export default defineConfig(({ mode }) => ({
  server: { port: 3000 },
  define: {
    'import.meta.env.VITE_BUILD_COMMIT': JSON.stringify(commit),
  },
  resolve: { tsconfigPaths: true },
  /* The map's worker is an ES module that imports a shared chunk. */
  worker: { format: 'es' },
  plugins: [
    tailwindcss(),
    tanstackStart({
      /*
       * The one page the offline worker serves for every address under `/app`
       * (docs/design/offline-day.md): only the root route is rendered into it,
       * so the browser matches the address it is really at. No other page is
       * prerendered, and nothing is served from it by the server.
       */
      spa: { enabled: true, maskPath: '/app', prerender: { outputPath: shellOutput } },
    }),
    nitro({
      publicAssets: [publicFiles(mode)],
      vercel: {
        functions: { environment: vercelFunctionEnvironment(), regions: vercelRegions },
      },
    }),
    // The React plugin must come after the Start plugin.
    viteReact(),
    babel({ presets: [compiler] }),
    messagesByArea(),
    serverBytes(),
    sourceMaps(commit),
    offlineWorker({ commit, real: loadEnv(mode, process.cwd(), 'VITE_').VITE_PROTOTYPE === '0' }),
  ],
}))
