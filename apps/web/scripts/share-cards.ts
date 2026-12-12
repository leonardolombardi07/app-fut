/*
 * Draws the share cards (`src/lib/link-preview/cards.ts`) into
 * `apps/web/public/og`, with the same templates the server draws a
 * championship's picture with, and lists them in `cards.gen.ts`.
 *
 *   node apps/web/scripts/share-cards.ts
 *   node apps/web/scripts/share-cards.ts --check
 *   node apps/web/scripts/share-cards.ts --samples <folder>
 *
 * A card's file is named by a hash of what draws it: its SVG, whose text is
 * outlined from the bundled fonts (no machine's font is read), and the
 * version of the engine that turns it into PNG. Chat apps keep a picture by
 * its address for as long as they like, so a card that changes gets a new
 * one. `cards.gen.ts` also carries `drawing`, a hash of every card and of the
 * samples below: the pictures made from data put it in their addresses, so
 * a change to the templates, the fonts, the tokens or the mark gives each of
 * them a new address too.
 *
 * `--check` (run by `pnpm check`) draws the SVGs again and fails when
 * `cards.gen.ts` or the files in `public/og` are not what they would be: run
 * the script and commit what it writes. Hashing the SVG rather than the PNG
 * keeps the check the same on Windows and Linux. `--samples` also draws the
 * pictures made from data into a folder, to look at them.
 *
 * The templates are app code (JSX, `@/` imports, bytes inlined by a Vite
 * plugin), so they are loaded through Vite, as the server build loads them.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { messagesByArea } from '../vite/messages-by-area.ts'
import { serverBytes } from '../vite/server-bytes.ts'

const app = join(dirname(fileURLToPath(import.meta.url)), '..')
const folder = join(app, 'public', 'og')
const listFile = join(app, 'src', 'lib', 'link-preview', 'cards.gen.ts')
const rerun = 'node apps/web/scripts/share-cards.ts'

type Picture = Record<string, unknown>
type Templates = {
  cardNames: readonly string[]
  cardPicture: (name: string) => Picture
  renderSvg: (picture: Picture) => Promise<string>
  drawPng: (svg: string) => Promise<Uint8Array>
  shareWidth: number
  shareHeight: number
}

/** The PNG engine's version: the same SVG drawn by another one is another picture. */
const engine = (
  JSON.parse(
    readFileSync(join(app, 'node_modules', '@resvg', 'resvg-wasm', 'package.json'), 'utf8'),
  ) as { version: string }
).version

function hashOf(...parts: string[]): string {
  return createHash('sha256').update(parts.join('\n')).digest('hex')
}

/** The largest a picture may weigh: some chat apps show none above 300 KB. */
const heaviest = 300_000

function checked(name: string, png: Uint8Array, templates: Templates): Buffer {
  const bytes = Buffer.from(png)
  const width = bytes.readUInt32BE(16)
  const height = bytes.readUInt32BE(20)
  if (width !== templates.shareWidth || height !== templates.shareHeight) {
    throw new Error(`${name} is ${String(width)}x${String(height)}`)
  }
  if (bytes.byteLength > heaviest) {
    throw new Error(`${name} weighs ${String(bytes.byteLength)} bytes, over ${String(heaviest)}`)
  }
  return bytes
}

/** Pictures made from data, with names that try the layout: short, long, one endless word. */
const samples: Record<string, Picture> = {
  'championship-running': {
    register: 'celebration',
    kicker: 'Campeonato',
    headline: 'Copa do Aterro',
    detail: '28 de nov. de 2026 - 23 de jan. de 2027',
    line: 'Campo do Aterro',
    signed: true,
  },
  'championship-finished': {
    register: 'celebration',
    kicker: 'Campeonato · Encerrado',
    headline: 'Liga do Aterro · Série A 2026',
    badge: { label: 'Campeão', value: 'Real Madruga' },
    detail: '5 de dez. de 2026',
    line: 'Arena Society do Flamengo',
    signed: true,
  },
  'championship-long': {
    register: 'celebration',
    kicker: 'Campeonato · Encerrado',
    headline: 'Torneio de Verão dos Veteranos da Zona Norte e Convidados 2026',
    badge: { label: 'Campeão', value: 'Associação Atlética dos Amigos do Bairro Peixoto' },
    detail: '28 de nov. de 2026, 08:00 - 23 de jan. de 2027, 18:00',
    line: 'Centro Esportivo Municipal Professor Miécimo da Silva',
    signed: true,
  },
  'championship-bare': {
    register: 'celebration',
    kicker: 'Campeonato',
    headline: 'Copa',
    detail: '12 de dez. de 2026',
    signed: true,
  },
  'session-named': {
    register: 'calm',
    kicker: 'Pelada',
    headline: 'Quinta no Aterro',
    line: 'Quem é do grupo abre a pelada, com a lista, os times e o placar.',
    signed: true,
  },
  'session-wide-letters': {
    register: 'calm',
    kicker: 'Pelada',
    headline: 'Mamma Mia WWW',
    line: 'Quem é do grupo abre a pelada, com a lista, os times e o placar.',
    signed: true,
  },
  'session-one-word': {
    register: 'calm',
    kicker: 'Pelada',
    headline: 'Supercalifragilisticexpialidoce',
    line: 'Quem é do grupo abre a pelada, com a lista, os times e o placar.',
    signed: true,
  },
}

const server = await createServer({
  root: app,
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
  resolve: { tsconfigPaths: true },
  plugins: [messagesByArea(), serverBytes()],
})

const checking = process.argv.includes('--check')

try {
  const templates = (await server.ssrLoadModule('/scripts/share-cards-entry.ts')) as Templates
  const cards = await Promise.all(
    templates.cardNames.map(async (name) => {
      const svg = await templates.renderSvg(templates.cardPicture(name))
      return { name, svg, file: `${name}-${hashOf(engine, svg).slice(0, 8)}.png` }
    }),
  )
  const sampleSvgs = await Promise.all(
    Object.values(samples).map((picture) => templates.renderSvg(picture)),
  )
  const drawing = hashOf(engine, ...cards.map((card) => card.file), ...sampleSvgs).slice(0, 12)
  const list = [
    `/* GENERATED by \`${rerun}\`, with the files it names. Do not edit. */`,
    "import { type CardName } from './cards'",
    '',
    '/** Where each share card is served: a file in `public/og`, named by what draws it. */',
    'export const cardFiles: Record<CardName, string> = {',
    ...cards.map((card) => `  ${card.name}: '/og/${card.file}',`),
    '}',
    '',
    '/** A hash of what draws every picture: in the address of each one made from data. */',
    `export const drawing = '${drawing}'`,
    '',
  ].join('\n')

  if (checking) {
    const stale: string[] = []
    const written = existsSync(listFile)
      ? readFileSync(listFile, 'utf8').replace(/\r\n/g, '\n')
      : ''
    if (written !== list) stale.push('cards.gen.ts')
    const wanted = new Set(cards.map((card) => card.file))
    const present = existsSync(folder) ? readdirSync(folder) : []
    for (const file of wanted) if (!present.includes(file)) stale.push(`missing public/og/${file}`)
    for (const file of present) if (!wanted.has(file)) stale.push(`left over public/og/${file}`)
    if (stale.length > 0) {
      console.error(`The share cards are stale (${stale.join(', ')}). Run \`${rerun}\` and commit.`)
      process.exitCode = 1
    } else {
      console.log(`The ${String(cards.length)} share cards are current (drawing ${drawing}).`)
    }
  } else {
    rmSync(folder, { recursive: true, force: true })
    mkdirSync(folder, { recursive: true })
    for (const card of cards) {
      writeFileSync(
        join(folder, card.file),
        checked(card.name, await templates.drawPng(card.svg), templates),
      )
    }
    writeFileSync(listFile, list)
    console.log(`Wrote ${String(cards.length)} cards to ${folder} (drawing ${drawing})`)

    const at = process.argv.indexOf('--samples')
    const out = at === -1 ? undefined : process.argv[at + 1]
    if (out !== undefined) {
      mkdirSync(out, { recursive: true })
      const names = Object.keys(samples)
      for (const [index, svg] of sampleSvgs.entries()) {
        const name = names[index] ?? String(index)
        writeFileSync(
          join(out, `${name}.png`),
          checked(name, await templates.drawPng(svg), templates),
        )
      }
      console.log(`Wrote ${String(readdirSync(out).length)} samples to ${out}`)
    }
  }
} finally {
  await server.close()
}
