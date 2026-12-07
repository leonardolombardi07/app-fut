import { resolveFixed } from '@repo/design-tokens'
import { Resvg, initWasm } from '@resvg/resvg-wasm'
/*
 * The wasm and the fonts travel inside the server bundle as data: read from
 * `node_modules` by path, they would be missing on Vercel. Only the image
 * route loads this module, so no other request pays for them.
 */
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm?bytes'
import barlow from '@fontsource/barlow-condensed/files/barlow-condensed-latin-900-normal.woff?bytes'
import teletext from '@fontsource/vt323/files/vt323-latin-400-normal.woff?bytes'
import satori from 'satori'
import {
  logoBall,
  logoLines,
  logoPanel,
  logoSize,
  logoTile,
} from '@/components/icons/logo-geometry'
import { messageText as text } from '@/lib/messages'

/*
 * The picture a chat app shows for a shared championship: 1200x630, in the
 * celebration register (the stage's ink, the volt, the scoreboard's type),
 * laid out as the site's own share image (`public/og.png`). Satori lays it out
 * as SVG and resvg draws it as PNG; both are JavaScript and WebAssembly, so it
 * runs the same on Windows and in a Vercel function.
 */

export const shareWidth = 1200
export const shareHeight = 630

/** What the picture says: also what its address's version is made from. */
export type ShareCard = { name: string; dates: string; place: string | undefined }

/** Bytes the build inlined as base64 (`vite/server-bytes.ts`). */
function bytesOf(base64: string): Buffer {
  return Buffer.from(base64, 'base64')
}

let ready: Promise<void> | undefined

/** Once per instance: the wasm is compiled on first use. */
function ensureReady(): Promise<void> {
  ready ??= initWasm(bytesOf(resvgWasm))
  return ready
}

/* The celebration register keeps its colours in every theme. */
const stage = resolveFixed()
const left = 96

function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox={`0 0 ${String(logoSize)} ${String(logoSize)}`}>
      <path d={logoTile} fill={stage.volt} />
      <path d={logoLines} fill={stage['on-volt']} />
      <path d={logoBall} fill={stage['on-volt']} />
      <path d={logoPanel} fill={stage.volt} />
    </svg>
  )
}

/** The ball, huge and faint, running off the right edge, with the scoreboard's scanlines. */
function Backdrop() {
  const lines = Array.from({ length: Math.ceil(shareHeight / 4) }, (_, index) => index * 4)
  return (
    <svg
      width={shareWidth}
      height={shareHeight}
      viewBox={`0 0 ${String(shareWidth)} ${String(shareHeight)}`}
      style={{ position: 'absolute', left: 0, top: 0 }}
    >
      {lines.map((y) => (
        <rect key={y} x={0} y={y} width={shareWidth} height={1} fill="rgba(255,255,255,0.03)" />
      ))}
      <g transform="translate(720 -120) scale(18.75)" fill="rgba(255,255,255,0.045)">
        <path d={logoLines} />
        <path d={logoBall} />
      </g>
    </svg>
  )
}

/** The name's size: as large as fits in two lines, smaller for a long name. */
function nameSize(name: string): number {
  /* Barlow Condensed Black in capitals runs about half an em a letter. */
  const perLine = Math.max(1, Math.ceil(name.length / 2))
  const fitted = Math.floor((shareWidth - left * 2) / (perLine * 0.5))
  /* Two lines must fit the name's band. */
  return Math.max(56, Math.min(name.length <= 14 ? 160 : 128, fitted))
}

/*
 * Three fixed bands, so a long name never pushes the dates off the picture:
 * the mark and the kicker, the name (two lines at most, centred in its band),
 * the dates and the place.
 */
const nameTop = 196
const nameHeight = 270

function Card({ card }: { card: ShareCard }) {
  const name = card.name.toLocaleUpperCase('pt-BR')
  const width = shareWidth - left * 2
  return (
    <div
      style={{
        width: shareWidth,
        height: shareHeight,
        display: 'flex',
        position: 'relative',
        backgroundColor: stage.stage,
        fontFamily: 'Brand',
      }}
    >
      <Backdrop />
      <div
        style={{
          position: 'absolute',
          left,
          top: 72,
          display: 'flex',
          alignItems: 'center',
          gap: 28,
        }}
      >
        <Mark size={96} />
        <div style={{ display: 'flex', color: stage.volt, fontSize: 34, letterSpacing: 4 }}>
          {text('meta.share.competition.kicker').toLocaleUpperCase('pt-BR')}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left,
          top: nameTop,
          width,
          height: nameHeight,
          display: 'flex',
          alignItems: 'center',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'block',
            width,
            color: stage['on-stage'],
            fontSize: nameSize(name),
            lineHeight: 1,
            letterSpacing: 2,
            lineClamp: 2,
          }}
        >
          {name}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left,
          bottom: 56,
          width,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <div style={{ display: 'flex', fontFamily: 'Teletext', fontSize: 50, color: stage.volt }}>
          {card.dates}
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 30,
            letterSpacing: 2,
            color: stage['on-stage-muted'],
          }}
        >
          <span>{(card.place ?? '').toLocaleUpperCase('pt-BR')}</span>
          <span>{text('app.name').toLocaleUpperCase('pt-BR')}</span>
        </div>
      </div>
    </div>
  )
}

/** The championship's share picture, as PNG bytes. */
export async function renderShareImage(card: ShareCard): Promise<Uint8Array> {
  await ensureReady()
  const svg = await satori(<Card card={card} />, {
    width: shareWidth,
    height: shareHeight,
    fonts: [
      { name: 'Brand', data: bytesOf(barlow), weight: 900, style: 'normal' },
      { name: 'Teletext', data: bytesOf(teletext), weight: 400, style: 'normal' },
    ],
  })
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: shareWidth } }).render().asPng()
  return png
}
