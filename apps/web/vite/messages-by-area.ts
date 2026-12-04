import { readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { type Plugin } from 'vite'

/*
 * Messages travel with the code that shows them.
 *
 * The pt-BR messages are split by area, one file each in
 * `packages/i18n/src/messages/pt-BR`. For every module of the app, this
 * plugin finds the message ids the module names, as a literal
 * (`'stats.title'`) or as the fixed start of one (`` `position.${p}` ``,
 * `'position.' + p`), and puts in front of it an import of each area those
 * ids come from, handed to `addMessages`. So an area lands in the chunk of
 * the code that uses it: the shell's in the first script, a screen's with
 * the screen, a sheet's with the sheet. A module runs before anything it
 * exports can render, so its messages are always there first, on the server
 * and in the browser, with no loading step and no flash of ids.
 *
 * Ids are still checked by type against every area (`MessageKey`). An id
 * that reaches `formatMessage` without having been named in any module that
 * was loaded is reported by react-intl as missing.
 */

const app = resolve(import.meta.dirname, '..')
const areasDir = resolve(app, '../../packages/i18n/src/messages/pt-BR')
const store = resolve(app, 'src/lib/messages.ts')

type Area = { file: string; exportName: string }

/** Every message id, and the area it is in. */
async function readAreas(): Promise<Map<string, Area>> {
  const byKey = new Map<string, Area>()
  const files = readdirSync(areasDir).filter((name) => name.endsWith('.ts') && name !== 'index.ts')
  for (const name of files) {
    const file = join(areasDir, name)
    const loaded: unknown = await import(pathToFileURL(file).href)
    if (typeof loaded !== 'object' || loaded === null) throw new Error(`${name} did not load`)
    const exports: [string, unknown][] = Object.entries(loaded)
    const [only] = exports
    if (exports.length !== 1 || only === undefined) {
      throw new Error(`${name} must export exactly one message area`)
    }
    const [exportName, messages] = only
    if (typeof messages !== 'object' || messages === null) {
      throw new Error(`${name}: ${exportName} is not a message area`)
    }
    const area: Area = { file, exportName }
    for (const key of Object.keys(messages)) {
      const known = byKey.get(key)
      if (known !== undefined) {
        throw new Error(`Message ${key} is in both ${known.exportName} and ${exportName}`)
      }
      byKey.set(key, area)
    }
  }
  return byKey
}

/** Areas by every dotted start of their ids: `position.` leads to the area of `position.GOL`. */
function indexPrefixes(byKey: ReadonlyMap<string, Area>): Map<string, Set<Area>> {
  const byPrefix = new Map<string, Set<Area>>()
  for (const [key, area] of byKey) {
    for (let dot = key.indexOf('.'); dot !== -1; dot = key.indexOf('.', dot + 1)) {
      const prefix = key.slice(0, dot + 1)
      const areas = byPrefix.get(prefix) ?? new Set<Area>()
      areas.add(area)
      byPrefix.set(prefix, areas)
    }
  }
  return byPrefix
}

/** A string in the code: whole, or the fixed start of a template literal. */
type Text = { text: string; open: boolean }

function cookedOf(quasi: unknown): string | undefined {
  if (typeof quasi !== 'object' || quasi === null || !('value' in quasi)) return undefined
  const { value } = quasi
  if (typeof value !== 'object' || value === null || !('cooked' in value)) return undefined
  return typeof value.cooked === 'string' ? value.cooked : undefined
}

/** Every string literal and template start in a parsed module. */
function textsIn(node: unknown, found: Text[]): Text[] {
  if (Array.isArray(node)) {
    for (const child of node) textsIn(child, found)
    return found
  }
  if (typeof node !== 'object' || node === null || !('type' in node)) {
    if (typeof node === 'object' && node !== null) {
      for (const value of Object.values(node)) textsIn(value, found)
    }
    return found
  }
  if (node.type === 'Literal' && 'value' in node) {
    if (typeof node.value === 'string') found.push({ text: node.value, open: false })
    return found
  }
  if (node.type === 'TemplateLiteral' && 'quasis' in node && 'expressions' in node) {
    const { quasis, expressions } = node
    if (Array.isArray(quasis) && Array.isArray(expressions)) {
      const cooked = cookedOf(quasis[0])
      if (cooked !== undefined) found.push({ text: cooked, open: expressions.length > 0 })
    }
  }
  for (const value of Object.values(node)) textsIn(value, found)
  return found
}

/** Looks like an id or the start of one: `stats.title`, `position.`. */
const idLike = /^[a-zA-Z][\w-]*\.[\w.-]*$/

/** The areas a module names ids from. */
function areasIn(
  texts: readonly Text[],
  byKey: ReadonlyMap<string, Area>,
  byPrefix: ReadonlyMap<string, ReadonlySet<Area>>,
): Set<Area> {
  const found = new Set<Area>()
  for (const { text, open } of texts) {
    if (!idLike.test(text)) continue
    const exact = byKey.get(text)
    if (exact !== undefined) {
      found.add(exact)
      continue
    }
    /* A start that goes on in code: everything under its last dot. */
    if (!open && !text.endsWith('.')) continue
    const prefix = text.slice(0, text.lastIndexOf('.') + 1)
    for (const area of byPrefix.get(prefix) ?? []) found.add(area)
  }
  return found
}

/** The app's and the workspace packages' own source, not the messages themselves. */
function isSource(id: string): boolean {
  const path = (id.split('?')[0] ?? '').replaceAll('\\', '/')
  return (
    /\.[cm]?[jt]sx?$/.test(path) &&
    !path.includes('/node_modules/') &&
    !path.includes('/packages/i18n/') &&
    path !== store.replaceAll('\\', '/') &&
    (path.includes('/apps/web/src/') || path.includes('/packages/'))
  )
}

export function messagesByArea(): Plugin {
  let byKey: Map<string, Area> | undefined
  let byPrefix: Map<string, Set<Area>> | undefined
  return {
    name: 'messages-by-area',
    /* After the router has split route files, so each piece names its own ids. */
    enforce: 'post',
    async buildStart() {
      byKey = await readAreas()
      byPrefix = indexPrefixes(byKey)
    },
    transform(code, id) {
      if (byKey === undefined || byPrefix === undefined || !isSource(id)) return undefined
      const areas = [...areasIn(textsIn(this.parse(code), []), byKey, byPrefix)]
      if (areas.length === 0) return undefined
      const names = areas.map((area) => `__messages_${area.exportName}`)
      const imports = areas.map(
        (area, index) =>
          `import { ${area.exportName} as ${names[index] ?? ''} } from ${JSON.stringify(area.file)};`,
      )
      /* All on the first line, so every other line keeps its number. */
      const prelude = `import { addMessages as __addMessages } from ${JSON.stringify(store)};${imports.join('')}__addMessages(${names.join(', ')});`
      return { code: prelude + code, map: null }
    },
  }
}
