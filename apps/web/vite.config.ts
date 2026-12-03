import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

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
  ],
})
