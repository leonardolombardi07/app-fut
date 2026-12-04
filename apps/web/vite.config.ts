import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact, { reactCompilerPreset } from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'
import { messagesByArea } from './vite/messages-by-area.ts'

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

export default defineConfig({
  server: { port: 3000 },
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
  ],
})
