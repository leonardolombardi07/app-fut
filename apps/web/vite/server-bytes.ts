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
    async resolveId(source, importer) {
      if (!source.endsWith(suffix)) return null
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
