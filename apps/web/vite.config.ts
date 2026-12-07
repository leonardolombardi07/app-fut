import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact, { reactCompilerPreset } from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'
import { messagesByArea } from './vite/messages-by-area.ts'
import { serverBytes } from './vite/server-bytes.ts'

/**
 * React Compiler memoizes the components and hooks of the client build.
 *
 * The tables are left out: their headers and cells read sorting, sizes and
 * `meta` through TanStack Table's methods on objects that keep their identity
 * (`column.getIsSorted()`), which the compiler would cache and show stale.
 * TanStack Virtual's hooks are skipped by the compiler on its own.
 */
const compiler = reactCompilerPreset()
compiler.rolldown.filter = {
  ...compiler.rolldown.filter,
  id: { exclude: [/[\\/](attribute-table|stats-table|data-table)[\\/]/] },
}

/**
 * Which commit a build is, for logs and error reports (`src/lib/build.ts`):
 * Vercel's, else the checkout's, else none.
 */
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
 * The migrations this build is made with, oldest first: what the server
 * compares with the database's record (`src/lib/server/migrations.ts`). Only
 * server code names it, so it reaches no script the browser loads.
 */
function migrationsOf(): string[] {
  const folder = new URL('./migrations/', import.meta.url)
  if (!existsSync(folder)) return []
  return readdirSync(folder, { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && existsSync(new URL(`${entry.name}/migration.sql`, folder)),
    )
    .map((entry) => entry.name)
    .sort()
}

export default defineConfig({
  server: { port: 3000 },
  define: {
    'import.meta.env.VITE_BUILD_COMMIT': JSON.stringify(commitOf()),
    'import.meta.env.VITE_BUILD_MIGRATIONS': JSON.stringify(migrationsOf()),
  },
  resolve: { tsconfigPaths: true },
  /* The map's worker is an ES module that imports a shared chunk. */
  worker: { format: 'es' },
  plugins: [
    tailwindcss(),
    tanstackStart(),
    nitro(),
    // The React plugin must come after the Start plugin.
    viteReact(),
    babel({ presets: [compiler] }),
    messagesByArea(),
    serverBytes(),
  ],
})
