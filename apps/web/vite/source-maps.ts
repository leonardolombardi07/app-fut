import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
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
 * A script a package ships already built (a worker it loads by
 * `new URL('./x.js', import.meta.url)`) is copied into the output as it is,
 * not built, so it keeps the package's own `sourceMappingURL` comment and its
 * map stays behind. The same rule holds for it: the comment goes and the map
 * (the file it names beside the package's script, or an inline one) is
 * emitted beside the copy, so it is moved out and sent like the others.
 *
 * Only the browser's build: the web server's own errors are not sent to Sentry,
 * and its code runs in the function, which no browser reads.
 */

/** A map named at a script's or a style's end: `//# sourceMappingURL=x` or `/*# ... *\/`. */
const mapComment =
  /\n?(?:\/\/[#@] sourceMappingURL=(\S+)|\/\*[#@] sourceMappingURL=(\S+?)\s*\*\/)\s*$/

const inlineMap = /^data:application\/json(?:;charset=[^;,]+)?;base64,(.+)$/

/** The map a copied file names, read where it was copied from; undefined where there is none to read. */
function mapNamed(named: string, from: string | undefined): string | undefined {
  const inline = inlineMap.exec(named)
  if (inline?.[1] !== undefined) return Buffer.from(inline[1], 'base64').toString('utf8')
  if (from === undefined || named.includes(':')) return undefined
  const path = resolve(dirname(from), decodeURIComponent(named.split(/[?#]/)[0] ?? ''))
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

/** `apps/web/.source-maps`, wherever the build is started from (the release reads it there). */
const folder = fileURLToPath(new URL('../.source-maps', import.meta.url))

export function sourceMaps(release: string): Plugin {
  let root = process.cwd()
  return {
    name: 'source-maps',
    apply: 'build',
    configResolved(config) {
      root = config.root
    },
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
    generateBundle(_options, bundle) {
      if (this.environment.name !== 'client') return
      for (const file of Object.values(bundle)) {
        if (file.type !== 'asset' || !/\.(?:m?js|css)$/.test(file.fileName)) continue
        const text =
          typeof file.source === 'string' ? file.source : new TextDecoder().decode(file.source)
        const found = mapComment.exec(text)
        if (found === null) continue
        const named = found[1] ?? found[2] ?? ''
        const original = file.originalFileNames[0]
        const from =
          original === undefined
            ? undefined
            : isAbsolute(original)
              ? original
              : resolve(root, original)
        file.source = text.slice(0, found.index)
        const map = mapNamed(named, from)
        const mapName = `${file.fileName}.map`
        /* Moved out with the rest in `writeBundle`; a map that cannot be read is only not sent. */
        if (map !== undefined && !(mapName in bundle)) {
          this.emitFile({ type: 'asset', fileName: mapName, source: map })
        }
      }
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
