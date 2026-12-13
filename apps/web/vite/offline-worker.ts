import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { transformWithOxc, type Plugin } from 'vite'
import { type ReleaseList } from '../src/lib/offline/messages.ts'

/*
 * The offline worker, written as `/sw.js` (docs/design/offline-day.md,
 * section 4). Its source is `worker/sw.ts`, one classic script; this puts in
 * front of it the lists of what this build's app needs with no connection,
 * which are known only when the browser's bundle is whole:
 *
 *   shell  what opens the app: all the entry imports, the `/app` layout with
 *          what its own files open on demand (its menus and sheets), what the
 *          first script loads on demand outside any screen (the data layer,
 *          the device store) with all that code loads in turn, and the app's
 *          icons and manifest
 *   day    what the screens under `routes/app/pelada/$sessionId` import,
 *          statically or on demand (every sheet a day can open), beyond the
 *          shell
 *
 * Neither follows an import on demand into another screen, nor into code that
 * is nothing without the network (`needsNetwork`). What a screen outside the
 * day opens on demand is not the shell's: the worker keeps it when it is used.
 *
 * each with its stylesheets, the files it names (workers, WebAssembly) and a
 * stylesheet's Latin fonts. The lists follow the routes: a new screen or sheet
 * of a day is in the next build's list with nobody editing one.
 *
 * `pnpm dev` and prototype builds get the worker that retires instead
 * (`worker/retire.ts`): there the app is never answered from a cache.
 */

const app = resolve(import.meta.dirname, '..')
const workerSource = resolve(app, 'worker/sw.ts')
const retireSource = resolve(app, 'worker/retire.ts')

/** The worker's address: at the root, so its scope may be `/app`. */
export const workerFile = 'sw.js'

/** Where TanStack Start writes its shell, the one page for every address under `/app` (`vite.config.ts`). */
export const shellOutput = '/app-shell'

/** The address that file is served at (by a static host, or `routes/app-shell[.]html.ts`). */
const shellPage = `${shellOutput}.html`

/** Served from `public/` and by a route, under the same names in every build. */
const plainFiles = [
  '/manifest.webmanifest',
  '/favicon.ico',
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
]

const layoutRoute = '/src/routes/app/route.tsx'
const layoutFiles = '/src/routes/app/-route/'
const dayRoutes = '/src/routes/app/pelada/$sessionId/'

/** Code with nothing to show offline (a map is its tiles): never kept ahead of use. */
const needsNetwork = ['/node_modules/maplibre-gl/']

/**
 * The most each list may weigh, before compression (measured 2026-12-12: the
 * shell about 3.6 MB, of which SQLite's WebAssembly is 1.1 MB; the day about
 * 3.7 MB more). A stray import that drags other screens into what a device
 * fetches ahead of use fails the build here.
 */
const shellBudget = 4_500_000
const dayBudget = 5_000_000

type Chunk = {
  fileName: string
  isEntry: boolean
  imports: readonly string[]
  dynamicImports: readonly string[]
  moduleIds: readonly string[]
  code: string
}

type Asset = { fileName: string; text: string | undefined; bytes: number }

function pathOf(id: string): string {
  return (id.split('?')[0] ?? '').replaceAll('\\', '/')
}

/** A route's own piece, cut out of its file by the router (`?tsr-split=component`). */
function isRoutePiece(chunk: Chunk): boolean {
  return chunk.moduleIds.some((id) => id.includes('tsr-split') && pathOf(id).includes('/src/routes/'))
}

function holds(chunk: Chunk, test: (path: string) => boolean): boolean {
  return chunk.moduleIds.some((id) => test(pathOf(id)))
}

/**
 * Every chunk reached from `roots`: by static imports always, by an import
 * on demand when `follow` says so.
 */
function reach(
  chunks: ReadonlyMap<string, Chunk>,
  roots: Iterable<string>,
  follow: (from: Chunk, to: Chunk) => boolean,
): Set<string> {
  const seen = new Set<string>()
  const queue = [...roots]
  for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
    if (seen.has(name)) continue
    const chunk = chunks.get(name)
    if (chunk === undefined) continue
    seen.add(name)
    queue.push(...chunk.imports)
    for (const target of chunk.dynamicImports) {
      const to = chunks.get(target)
      if (to !== undefined && follow(chunk, to)) queue.push(target)
    }
  }
  return seen
}

function never(): boolean {
  return false
}

/** A font the app's language does not need: every subset but plain Latin. */
function isOtherAlphabet(name: string): boolean {
  return /\.(?:woff2?|ttf|otf|eot)$/.test(name) && !/-latin-(?!ext)/.test(name)
}

/**
 * The files a set of chunks names beside its own code: found by their names
 * in the text (a stylesheet a chunk loads, a worker or WebAssembly it opens by
 * address, a font a stylesheet names), followed through the files found.
 */
function named(texts: Iterable<string>, assets: ReadonlyMap<string, Asset>): Set<string> {
  const found = new Set<string>()
  const queue = [...texts]
  for (let text = queue.pop(); text !== undefined; text = queue.pop()) {
    for (const asset of assets.values()) {
      if (found.has(asset.fileName) || isOtherAlphabet(asset.fileName)) continue
      /* Older formats of a font the browser never asks for beside `woff2`. */
      if (/\.(?:woff|ttf|otf|eot)$/.test(asset.fileName)) continue
      if (!text.includes(basename(asset.fileName))) continue
      found.add(asset.fileName)
      if (asset.text !== undefined) queue.push(asset.text)
    }
  }
  return found
}

function lists(
  chunks: ReadonlyMap<string, Chunk>,
  assets: ReadonlyMap<string, Asset>,
): Pick<ReleaseList, 'shell' | 'day'> {
  const all = [...chunks.values()]
  const entries = all.filter((chunk) => chunk.isEntry)
  if (entries.length === 0) throw new Error('offline-worker: the bundle has no entry')
  const layout = all.filter((chunk) => holds(chunk, (path) => path.endsWith(layoutRoute)))
  const day = all.filter((chunk) => holds(chunk, (path) => path.includes(dayRoutes)))
  if (layout.length === 0) throw new Error(`offline-worker: no chunk holds ${layoutRoute}`)
  if (day.length === 0) throw new Error(`offline-worker: no chunk holds ${dayRoutes}`)

  const first = reach(
    chunks,
    entries.map((chunk) => chunk.fileName),
    never,
  )
  const online = new Set(
    all
      .filter((chunk) =>
        holds(chunk, (path) => needsNetwork.some((part) => path.includes(part))),
      )
      .map((chunk) => chunk.fileName),
  )
  /* A rule that names nothing has rotted: the package moved or left. */
  if (online.size === 0) throw new Error('offline-worker: nothing matches needsNetwork')
  function worksOffline(chunk: Chunk): boolean {
    for (const name of reach(chunks, [chunk.fileName], never)) if (online.has(name)) return false
    return true
  }
  /* What the first script loads on demand that is no screen: loaders reach the data layer this way. */
  const besideScreens = [...first].flatMap((name) =>
    (chunks.get(name)?.dynamicImports ?? []).filter((target) => {
      const chunk = chunks.get(target)
      return chunk !== undefined && !isRoutePiece(chunk)
    }),
  )
  /*
   * The first script's own imports on demand are not followed: they are every
   * screen, and those that are no screen were named above. A file under
   * `routes` that is not the layout's is shared with screens: what it opens
   * on demand belongs to them.
   */
  const shellChunks = reach(
    chunks,
    [...first, ...besideScreens, ...layout.map((chunk) => chunk.fileName)],
    (from, to) =>
      !first.has(from.fileName) &&
      !isRoutePiece(to) &&
      worksOffline(to) &&
      (holds(from, (path) => path.endsWith(layoutRoute) || path.includes(layoutFiles)) ||
        !holds(from, (path) => path.includes('/src/routes/'))),
  )
  /* A route's options sit in the first script, which is no screen of the day: its pieces are. */
  const dayChunks = reach(
    chunks,
    day.filter((chunk) => !first.has(chunk.fileName)).map((chunk) => chunk.fileName),
    (from, to) =>
      !first.has(from.fileName) &&
      worksOffline(to) &&
      !(isRoutePiece(to) && !holds(to, (path) => path.includes(dayRoutes))),
  )
  if (dayChunks.size === 0) throw new Error(`offline-worker: no screen under ${dayRoutes}`)

  function withNamed(names: ReadonlySet<string>): Set<string> {
    const texts = [...names].map((name) => chunks.get(name)?.code ?? '')
    return new Set([...names, ...named(texts, assets)])
  }
  const shell = withNamed(shellChunks)
  const dayAll = withNamed(dayChunks)
  return {
    shell: [...shell].sort().map((name) => `/${name}`),
    day: [...dayAll]
      .filter((name) => !shell.has(name))
      .sort()
      .map((name) => `/${name}`),
  }
}

async function scriptOf(source: string): Promise<string> {
  const transformed = await transformWithOxc(readFileSync(source, 'utf8'), source, {})
  /* Where a file imported only types, the transform leaves this mark that it was a module. */
  const code = transformed.code.replace(/^export \{\};?\s*$/m, '')
  /* A classic script: the types it imported are gone, and nothing else may be imported. */
  if (/^\s*(?:import|export)\b/m.test(code)) {
    throw new Error(`offline-worker: ${source} must import types only and export nothing`)
  }
  return code
}

export function offlineWorker(options: { commit: string; real: boolean }): Plugin {
  return {
    name: 'offline-worker',
    /* `pnpm dev`: any worker a real build left on this address is retired. */
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if ((request.url ?? '').split('?')[0] !== `/${workerFile}`) {
          next()
          return
        }
        scriptOf(retireSource).then(
          (code) => {
            response.setHeader('content-type', 'text/javascript; charset=utf-8')
            response.setHeader('cache-control', 'no-store')
            response.end(code)
          },
          (error: unknown) => {
            next(error)
          },
        )
      })
    },
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        if (this.environment.name !== 'client') return
        if (!options.real) {
          this.emitFile({
            type: 'asset',
            fileName: workerFile,
            source: await scriptOf(retireSource),
          })
          return
        }
        const chunks = new Map<string, Chunk>()
        const assets = new Map<string, Asset>()
        for (const file of Object.values(bundle)) {
          if (file.fileName.endsWith('.map')) continue
          if (file.type === 'chunk') {
            chunks.set(file.fileName, file)
            continue
          }
          const text = /\.(?:css|m?js)$/.test(file.fileName)
            ? typeof file.source === 'string'
              ? file.source
              : new TextDecoder().decode(file.source)
            : undefined
          const bytes =
            typeof file.source === 'string' ? file.source.length : file.source.byteLength
          assets.set(file.fileName, { fileName: file.fileName, text, bytes })
        }
        const { shell, day } = lists(chunks, assets)
        function weigh(paths: readonly string[]): number {
          let bytes = 0
          for (const path of paths) {
            const name = path.slice(1)
            bytes += chunks.get(name)?.code.length ?? assets.get(name)?.bytes ?? 0
          }
          return bytes
        }
        const shellBytes = weigh(shell)
        if (shellBytes > shellBudget) {
          this.error(
            `offline-worker: the shell is ${String(shellBytes)} bytes, over its budget of ${String(shellBudget)}: something drags screens into what every device keeps at install`,
          )
        }
        const dayBytes = weigh(day)
        if (dayBytes > dayBudget) {
          this.error(
            `offline-worker: the day is ${String(dayBytes)} bytes, over its budget of ${String(dayBudget)}: something drags other screens into what a device keeps for a day`,
          )
        }
        for (const path of plainFiles) {
          if (path !== '/manifest.webmanifest' && !existsSync(resolve(app, `public${path}`))) {
            this.error(`offline-worker: ${path} is not in public/`)
          }
        }
        const worker = await scriptOf(workerSource)
        const named = { page: shellPage, shell: [...plainFiles, ...shell], day }
        const hash = createHash('sha256')
          .update(JSON.stringify(named))
          .update(worker)
          .digest('hex')
          .slice(0, 10)
        const list: ReleaseList = { release: `${options.commit || 'build'}-${hash}`, ...named }
        this.emitFile({
          type: 'asset',
          fileName: workerFile,
          source: `const __OFFLINE_LIST__ = ${JSON.stringify(list)};\n${worker}`,
        })
        this.info(
          `offline-worker: release ${list.release}; shell ${String(shell.length)} files, ${String(shellBytes)} bytes; day ${String(day.length)} more, ${String(dayBytes)} bytes`,
        )
      },
    },
  }
}
