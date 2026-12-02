/*
 * Renders the brand's files in `apps/web/public`: the favicons, the app icons
 * and the 1200x630 image chat apps show for a shared link. The shapes come
 * from the in-app mark's geometry and the words from the messages, so the
 * name is written in one place. A local Chrome or Edge draws them on a canvas
 * (no image library needed); set CHROME_PATH if neither is found.
 *
 *   node apps/web/scripts/brand-assets.ts
 *
 * Run it again after changing the mark, the name or the tagline, and commit
 * what it writes.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  logoBall,
  logoLines,
  logoPanel,
  logoSize,
  logoTile,
} from '../src/components/icons/logo-geometry.ts'
import tokens from '../../../packages/design-tokens/tokens/tokens.json' with { type: 'json' }
import { common } from '../../../packages/i18n/src/messages/pt-BR/common.ts'
import { meta } from '../../../packages/i18n/src/messages/pt-BR/meta.ts'

/** The brand's two colours, from the token primitives: the stage's ink and the volt. */
const logoInk = tokens.color.ink.$value
const logoVolt = tokens.color.volt.$value

const here = dirname(fileURLToPath(import.meta.url))
const publicDir = join(here, '..', 'public')
const fontFile = join(
  here,
  '..',
  'node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-900-normal.woff2',
)

/** Every raster file: its name, its side (or the share image's size), and how it is drawn. */
const rasters = [
  { file: 'favicon-16.png', width: 16, height: 16, kind: 'tile' },
  { file: 'favicon-32.png', width: 32, height: 32, kind: 'tile' },
  { file: 'favicon-48.png', width: 48, height: 48, kind: 'tile' },
  { file: 'icon-192.png', width: 192, height: 192, kind: 'tile' },
  { file: 'icon-512.png', width: 512, height: 512, kind: 'tile' },
  /* iOS rounds the corners itself and fills transparency with black: full bleed. */
  { file: 'apple-touch-icon.png', width: 180, height: 180, kind: 'bleed' },
  /* Launchers crop to any shape inside the central 80% circle. */
  { file: 'icon-maskable-512.png', width: 512, height: 512, kind: 'maskable' },
  { file: 'og.png', width: 1200, height: 630, kind: 'share' },
] as const

/** The three sizes packed into favicon.ico, for whatever ignores the SVG. */
const icoSizes = ['favicon-16.png', 'favicon-32.png', 'favicon-48.png'] as const

function findChrome(): string {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ]
  const found = candidates.find((path) => path !== undefined && existsSync(path))
  if (found === undefined) throw new Error('No Chrome or Edge found: set CHROME_PATH.')
  return found
}

/* Runs in the browser: draws every raster and prints each as "file base64" on its own line. */
function pageScript(input: {
  rasters: typeof rasters
  geometry: { size: number; tile: string; ball: string; panel: string; lines: string }
  colours: { ink: string; volt: string; muted: string; ghost: string; scan: string }
  text: { name: string; kicker: string; tagline: string }
}): string {
  return `
(async () => {
  const { rasters, geometry: g, colours: c, text } = ${JSON.stringify(input)}
  await document.fonts.load('900 100px Brand')
  const shapes = {
    tile: new Path2D(g.tile),
    ball: new Path2D(g.ball),
    panel: new Path2D(g.panel),
    lines: new Path2D(g.lines),
  }
  function motif(ctx, ball, panel) {
    ctx.fillStyle = ball
    ctx.fill(shapes.lines)
    ctx.fill(shapes.ball)
    ctx.fillStyle = panel
    ctx.fill(shapes.panel)
  }
  function at(ctx, x, y, side, draw) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(side / g.size, side / g.size)
    draw()
    ctx.restore()
  }
  const out = []
  for (const r of rasters) {
    const canvas = document.createElement('canvas')
    canvas.width = r.width
    canvas.height = r.height
    const ctx = canvas.getContext('2d')
    if (r.kind === 'tile') {
      at(ctx, 0, 0, r.width, () => {
        ctx.fillStyle = c.ink
        ctx.fill(shapes.tile)
        motif(ctx, c.volt, c.ink)
      })
    } else if (r.kind === 'bleed' || r.kind === 'maskable') {
      ctx.fillStyle = c.ink
      ctx.fillRect(0, 0, r.width, r.height)
      const side = r.kind === 'maskable' ? r.width * 0.78 : r.width
      const offset = (r.width - side) / 2
      at(ctx, offset, offset, side, () => motif(ctx, c.volt, c.ink))
    } else {
      share(ctx, r.width, r.height)
    }
    out.push(r.file + ' ' + canvas.toDataURL('image/png').split(',')[1])
  }
  const pre = document.createElement('pre')
  pre.id = 'out'
  pre.textContent = out.join('\\n')
  document.body.append(pre)

  function share(ctx, w, h) {
    const left = 96
    ctx.fillStyle = c.ink
    ctx.fillRect(0, 0, w, h)
    /* The scoreboard's scanlines, as on the landing page. */
    ctx.fillStyle = c.scan
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1)
    /* The ball, huge and faint, running off the right edge. */
    at(ctx, 720, -120, 600, () => {
      ctx.fillStyle = c.ghost
      ctx.fill(shapes.lines)
      ctx.fill(shapes.ball)
    })
    /* The mark, inverted to stand on ink. */
    at(ctx, left, 80, 112, () => {
      ctx.fillStyle = c.volt
      ctx.fill(shapes.tile)
      motif(ctx, c.ink, c.volt)
    })
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = c.volt
    ctx.font = '900 34px Brand'
    ctx.letterSpacing = '4px'
    ctx.fillText(text.kicker.toLocaleUpperCase('pt-BR'), left, 316)
    const name = text.name.toLocaleUpperCase('pt-BR')
    ctx.letterSpacing = '2px'
    let size = 200
    ctx.font = '900 ' + size + 'px Brand'
    while (ctx.measureText(name).width > w - left * 2) {
      size -= 4
      ctx.font = '900 ' + size + 'px Brand'
    }
    ctx.fillStyle = '#ffffff'
    ctx.fillText(name, left - 4, 480)
    ctx.letterSpacing = '0px'
    ctx.fillStyle = c.muted
    ctx.font = '500 44px "Segoe UI", "Helvetica Neue", Arial, sans-serif'
    ctx.fillText(text.tagline + '.', left, 550)
  }
})()
`
}

function render(): Map<string, Buffer> {
  const font = readFileSync(fontFile).toString('base64')
  const script = pageScript({
    rasters,
    geometry: {
      size: logoSize,
      tile: logoTile,
      ball: logoBall,
      panel: logoPanel,
      lines: logoLines,
    },
    colours: {
      ink: logoInk,
      volt: logoVolt,
      muted: '#9e9ea0',
      ghost: 'rgba(255,255,255,0.045)',
      scan: 'rgba(255,255,255,0.03)',
    },
    text: {
      name: common['app.name'],
      kicker: common['landing.kicker'],
      tagline: meta['meta.tagline'],
    },
  })
  const html = `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Brand;font-weight:900;src:url(data:font/woff2;base64,${font}) format('woff2')}</style><body><script>${script}</script>`
  const page = join(mkdtempSync(join(tmpdir(), 'brand-')), 'page.html')
  writeFileSync(page, html)
  const dom = execFileSync(
    findChrome(),
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--virtual-time-budget=15000',
      '--dump-dom',
      pathToFileURL(page).toString(),
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  const body = /<pre id="out">([\s\S]*?)<\/pre>/.exec(dom)?.[1]
  if (body === undefined) throw new Error('The page drew nothing: no output in the dumped DOM.')
  const files = new Map<string, Buffer>()
  for (const line of body.trim().split('\n')) {
    const [file, data] = line.split(' ')
    if (file !== undefined && data !== undefined) files.set(file, Buffer.from(data, 'base64'))
  }
  return files
}

/** An ICO whose entries are PNGs, which every browser that still asks for one reads. */
function ico(pngs: readonly Buffer[]): Buffer {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(pngs.length, 4)
  let offset = 6 + 16 * pngs.length
  const entries = pngs.map((png) => {
    const entry = Buffer.alloc(16)
    const side = png.readUInt32BE(16)
    entry.writeUInt8(side >= 256 ? 0 : side, 0)
    entry.writeUInt8(side >= 256 ? 0 : side, 1)
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(png.length, 8)
    entry.writeUInt32LE(offset, 12)
    offset += png.length
    return entry
  })
  return Buffer.concat([header, ...entries, ...pngs])
}

/** The tab icon most browsers use: crisp at every size, and the source of truth for the look. */
function svg(): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${logoSize} ${logoSize}">`,
    `<path fill="${logoInk}" d="${logoTile}"/>`,
    `<path fill="${logoVolt}" d="${logoLines}${logoBall}"/>`,
    `<path fill="${logoInk}" d="${logoPanel}"/>`,
    `</svg>`,
    '',
  ].join('\n')
}

const files = render()
for (const raster of rasters) {
  const png = files.get(raster.file)
  if (png === undefined) throw new Error(`Missing ${raster.file}`)
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  if (width !== raster.width || height !== raster.height) {
    throw new Error(
      `${raster.file} is ${width}x${height}, expected ${raster.width}x${raster.height}`,
    )
  }
  if (!raster.file.startsWith('favicon-')) writeFileSync(join(publicDir, raster.file), png)
}
writeFileSync(
  join(publicDir, 'favicon.ico'),
  ico(
    icoSizes.map((file) => {
      const png = files.get(file)
      if (png === undefined) throw new Error(`Missing ${file}`)
      return png
    }),
  ),
)
writeFileSync(join(publicDir, 'favicon.svg'), svg())
console.log(`Wrote ${rasters.length - icoSizes.length + 2} files to ${publicDir}`)
