import { readFileSync } from 'node:fs'
import { type Plugin } from 'vite'

/*
 * `import bytes from 'some-package/file.wasm?bytes'`: the file's bytes as a
 * base64 string, inside the server bundle. For what server code needs at run
 * time and must not read from `node_modules` by path, which a deployment does
 * not ship (the share image's WebAssembly and fonts). The browser build
 * refuses it: the bytes would land in a page's script.
 */

const suffix = '?bytes'

export function serverBytes(): Plugin {
  return {
    name: 'server-bytes',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!source.endsWith(suffix)) return null
      /*
       * The dev server's dependency scan reads route files whole, server
       * handlers included, before the server code is stripped from the browser
       * build. Throwing there aborts the scan, and without it every newly met
       * dependency reloads the page. Nothing is bundled by a scan: skip it.
       */
      if ('scan' in options && options.scan === true) return { id: source, external: true }
      if (this.environment.name === 'client') {
        throw new Error(`${source} is for server code only (imported by ${importer ?? 'unknown'})`)
      }
      const resolved = await this.resolve(source.slice(0, -suffix.length), importer, {
        skipSelf: true,
      })
      return resolved === null ? null : `${resolved.id}${suffix}`
    },
    load(id) {
      if (!id.endsWith(suffix)) return null
      const base64 = readFileSync(id.slice(0, -suffix.length)).toString('base64')
      return `export default ${JSON.stringify(base64)}`
    },
  }
}
