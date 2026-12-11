import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type Plugin } from 'vite'

/*
 * Source maps of the browser's scripts, for Sentry and never for the public
 * site. A build writes them "hidden" (no `sourceMappingURL` comment in the
 * served script) and this moves each one out of the browser's output as soon
 * as it is written, before Nitro copies that output into what is deployed
 * (`.vercel/output/static`, `.output/public`). They land in `.source-maps`
 * beside a copy of the script they map and the release the build carries:
 *
 *   .source-maps/release              the commit, as `VITE_BUILD_COMMIT` holds it
 *   .source-maps/assets/x-hash.js     the script as served at /assets/x-hash.js
 *   .source-maps/assets/x-hash.js.map its map
 *
 * which `scripts/source-maps-upload.mjs` sends to Sentry under that release,
 * matched by path (`~/assets/x-hash.js`): debug ids would add a snippet to
 * every script, and the bare client drops `debug_meta` with every other field
 * it does not keep (`src/lib/telemetry/sentry.ts`). The release's output scan
 * (`scripts/prototype-left-out.mjs`) fails a build that still serves a map.
 *
 * Only the browser's build: the web server's own errors are not sent to Sentry,
 * and its code runs in the function, which no browser reads.
 */

/** `apps/web/.source-maps`, wherever the build is started from (the release reads it there). */
const folder = fileURLToPath(new URL('../.source-maps', import.meta.url))

export function sourceMaps(release: string): Plugin {
  return {
    name: 'source-maps',
    apply: 'build',
    configEnvironment(name) {
      if (name !== 'client') return
      return { build: { sourcemap: 'hidden' } }
    },
    buildStart() {
      if (this.environment.name !== 'client') return
      /* An earlier build's maps would be sent under this release: start empty. */
      rmSync(folder, { recursive: true, force: true })
      mkdirSync(folder, { recursive: true })
      writeFileSync(join(folder, 'release'), release)
    },
    writeBundle(options) {
      if (this.environment.name !== 'client') return
      const outDir = options.dir
      if (outDir === undefined) return
      /*
       * Every map on disk, not only the chunks' own: a worker is bundled on its
       * own and its map arrives as an asset of the page's build.
       */
      for (const name of readdirSync(outDir, { recursive: true, encoding: 'utf8' })) {
        if (!name.endsWith('.map')) continue
        const kept = join(folder, name)
        mkdirSync(dirname(kept), { recursive: true })
        renameSync(join(outDir, name), kept)
        const script = name.slice(0, -'.map'.length)
        if (existsSync(join(outDir, script))) {
          copyFileSync(join(outDir, script), join(folder, script))
        }
      }
    },
  }
}
