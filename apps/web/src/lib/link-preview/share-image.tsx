import { resolveFixed, resolveTheme } from '@repo/design-tokens'
import { defaultLocale } from '@repo/i18n'
import { Resvg, initWasm } from '@resvg/resvg-wasm'
/*
 * The wasm and the fonts travel inside the server bundle as data: read from
 * `node_modules` by path, they would be missing on Vercel. Only the picture
 * routes and the script that draws the cards load this module, so no other
 * request pays for them.
 */
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm?bytes'
import barlowText from '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff?bytes'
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
import { type Register } from './cards'

/*
 * The picture a chat app shows for a shared link: 1200x630, the size every
 * one of them draws large, as a PNG far under the 300 KB some of them stop at
 * (flat colour packs to about 40 KB). One layout in the brand's two registers:
 * celebration (the stage's ink, the volt, the scoreboard's type) and calm
 * (paper and ink, no volt), so a picture near money or people never wears the
 * first. Satori lays it out as SVG and resvg draws it as PNG; both are
 * JavaScript and WebAssembly, so it runs the same in a script, on Windows and
 * in a Vercel function.
 */

export const shareWidth = 1200
export const shareHeight = 630

/** What a picture says: also what its address's version is made from. */
export type Picture = {
  register: Register
  /** What the page is, above the headline. */
  kicker: string
  /** Drawn large, in capitals: a name, or a card's headline. */
  headline: string
  /** A fact in the scoreboard's type: a championship's dates. */
  detail?: string | undefined
  /** Called out above the detail: who won. */
  badge?: { label: string; value: string } | undefined
  /** The last line: a sentence, or a place. */
  line?: string | undefined
  /** The product's name in the corner. Left out where the headline is that name. */
  signed: boolean
}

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

type Palette = {
  ground: string
  headline: string
  accent: string
  muted: string
  /** The mark's tile, and what is drawn on it. */
  tile: string
  onTile: string
  /** The huge ball behind everything, and how faint it is. */
  ghost: string
  ghostOpacity: number
  scanlines: boolean
}

/* The celebration register keeps its colours in every theme; the calm one is the light theme's. */
const stage = resolveFixed()
const paper = resolveTheme('light')

const palettes: Record<Register, Palette> = {
  celebration: {
    ground: stage.stage,
    headline: stage['on-stage'],
    accent: stage.volt,
    muted: stage['on-stage-muted'],
    tile: stage.volt,
    onTile: stage['on-volt'],
    ghost: stage['on-stage'],
    ghostOpacity: 0.045,
    scanlines: true,
  },
  calm: {
    ground: paper['surface-muted'],
    headline: paper.text,
    accent: paper['text-muted'],
    muted: paper['text-muted'],
    tile: paper.text,
    onTile: paper['surface-muted'],
    ghost: paper.text,
    ghostOpacity: 0.05,
    scanlines: false,
  },
}

const left = 88
const width = shareWidth - left * 2
const edge = 60

function Mark({ size, palette }: { size: number; palette: Palette }) {
  return (
    <svg width={size} height={size} viewBox={`0 0 ${String(logoSize)} ${String(logoSize)}`}>
      <path d={logoTile} fill={palette.tile} />
      <path d={logoLines} fill={palette.onTile} />
      <path d={logoBall} fill={palette.onTile} />
      <path d={logoPanel} fill={palette.tile} />
    </svg>
  )
}

/** The ball, huge and faint, running off the right edge; on the stage, the scoreboard's scanlines too. */
function Backdrop({ palette }: { palette: Palette }) {
  const lines = palette.scanlines
    ? Array.from({ length: Math.ceil(shareHeight / 4) }, (_, index) => index * 4)
    : []
  return (
    <svg
      width={shareWidth}
      height={shareHeight}
      viewBox={`0 0 ${String(shareWidth)} ${String(shareHeight)}`}
      style={{ position: 'absolute', left: 0, top: 0 }}
    >
      {lines.map((y) => (
        <rect
          key={y}
          x={0}
          y={y}
          width={shareWidth}
          height={1}
          fill={palette.ghost}
          fillOpacity={0.03}
        />
      ))}
      <g
        transform="translate(720 -120) scale(18.75)"
        fill={palette.ghost}
        fillOpacity={palette.ghostOpacity}
      >
        <path d={logoLines} />
        <path d={logoBall} />
      </g>
    </svg>
  )
}

/*
 * Barlow Condensed Black in capitals: about half an em a letter, spacing
 * included, more for the wide ones and less for the thin. Satori has no way
 * to measure, so the fit is reckoned, on the safe side.
 */
const emPerLetter = 0.5
const largest = 190
const smallest = 54

/** How many ordinary capitals a text is as wide as. */
function lettersIn(row: string): number {
  let letters = 0
  for (const letter of row) {
    letters += /[MW]/.test(letter) ? 1.45 : /[\sI.,:;!'|-]/.test(letter) ? 0.6 : 1
  }
  return letters
}

/** The size at which a line fills the picture's width. */
function sizeFor(row: string): number {
  return Math.floor(width / (Math.max(1, lettersIn(row)) * emPerLetter))
}

/** The two lines with the narrowest wider one, broken between words. */
function inTwo(words: readonly string[]): [string, string] {
  let best: [string, string] = [words.join(' '), '']
  let bestWidth = lettersIn(best[0])
  for (let cut = 1; cut < words.length; cut += 1) {
    const pair: [string, string] = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')]
    const pairWidth = Math.max(lettersIn(pair[0]), lettersIn(pair[1]))
    if (pairWidth < bestWidth) {
      best = pair
      bestWidth = pairWidth
    }
  }
  return best
}

/**
 * The headline as large as its band allows: on one line while that stays
 * large, else on two. A name too long for two lines is cut with an ellipsis.
 */
function fitHeadline(headline: string, band: number): { lines: string[]; size: number } {
  const words = headline.split(/\s+/).filter((word) => word !== '')
  const whole = words.join(' ')
  const oneLine = Math.min(largest, band, sizeFor(whole))
  if (words.length < 2 || oneLine >= 112) {
    return { lines: [whole], size: Math.max(smallest, oneLine) }
  }
  /* A mark that stood between two words opens no line. */
  const [first, second] = inTwo(words)
  const pair = [first, second.replace(/^[^\p{L}\p{N}]+\s+/u, '')]
  const size = Math.min(Math.floor(band / 2), ...pair.map(sizeFor))
  return { lines: pair, size: Math.max(smallest, size) }
}

const lineSize = 36
const lineHeight = 44
const detailHeight = 54
const badgeHeight = 60
const gap = 14
const headlineTop = 184

function Layout({ picture }: { picture: Picture }) {
  const palette = palettes[picture.register]
  const kicker = picture.kicker.toLocaleUpperCase(defaultLocale)
  const { line, detail, badge } = picture
  /* A sentence may take two lines; beside the product's name it has less room. */
  const lineWidth = picture.signed ? width - 260 : width
  const lineRows = line === undefined ? 0 : line.length * lineSize * 0.4 > lineWidth ? 2 : 1
  const blocks = [
    badge === undefined ? 0 : badgeHeight,
    detail === undefined ? 0 : detailHeight,
    Math.max(lineRows * lineHeight, picture.signed ? lineHeight : 0),
  ].filter((height) => height > 0)
  const footHeight = blocks.reduce((sum, height) => sum + height, 0) + gap * (blocks.length - 1)
  const band = shareHeight - edge - footHeight - 28 - headlineTop
  const fitted = fitHeadline(picture.headline.toLocaleUpperCase(defaultLocale), band)
  return (
    <div
      style={{
        width: shareWidth,
        height: shareHeight,
        display: 'flex',
        position: 'relative',
        backgroundColor: palette.ground,
        fontFamily: 'Brand',
      }}
    >
      <Backdrop palette={palette} />
      <div
        style={{
          position: 'absolute',
          left,
          top: 64,
          display: 'flex',
          alignItems: 'center',
          gap: 26,
        }}
      >
        <Mark size={88} palette={palette} />
        <div style={{ display: 'flex', color: palette.accent, fontSize: 34, letterSpacing: 4 }}>
          {kicker}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left,
          top: headlineTop,
          width,
          height: band,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {fitted.lines.map((row) => (
          <div
            key={row}
            style={{
              display: 'block',
              width,
              height: fitted.size,
              color: palette.headline,
              fontSize: fitted.size,
              lineHeight: 1,
              letterSpacing: 2,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {row}
          </div>
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          left,
          bottom: edge,
          width,
          display: 'flex',
          flexDirection: 'column',
          gap,
        }}
      >
        {badge === undefined ? null : (
          <div style={{ display: 'flex', height: badgeHeight }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                maxWidth: width,
                padding: '0 22px',
                borderRadius: 10,
                backgroundColor: palette.tile,
                color: palette.onTile,
                fontSize: 36,
                letterSpacing: 2,
              }}
            >
              <span style={{ opacity: 0.7 }}>{badge.label.toLocaleUpperCase(defaultLocale)}</span>
              <span
                style={{
                  display: 'block',
                  maxWidth: width - 260,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {badge.value.toLocaleUpperCase(defaultLocale)}
              </span>
            </div>
          </div>
        )}
        {detail === undefined ? null : (
          <div
            style={{
              display: 'flex',
              height: detailHeight,
              alignItems: 'center',
              fontFamily: 'Teletext',
              /* One line always: the scoreboard's type is 0.4 em a letter. */
              fontSize: Math.min(50, Math.floor(width / (detail.length * 0.4))),
              whiteSpace: 'nowrap',
              color: palette.accent,
            }}
          >
            {detail}
          </div>
        )}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 40,
            color: palette.muted,
          }}
        >
          <div
            style={{
              display: 'block',
              maxWidth: lineWidth,
              fontFamily: 'Text',
              fontSize: lineSize,
              lineHeight: `${String(lineHeight)}px`,
              lineClamp: 2,
            }}
          >
            {line ?? ''}
          </div>
          {picture.signed ? (
            <div
              style={{
                display: 'flex',
                fontSize: 30,
                lineHeight: `${String(lineHeight)}px`,
                letterSpacing: 2,
              }}
            >
              {text('app.name').toLocaleUpperCase(defaultLocale)}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/**
 * A share picture as SVG, with its text as outlines from the bundled fonts:
 * no system font is read, so the same picture gives the same SVG on any
 * machine. It is what a picture's address is made from (`share-cards.ts`).
 */
export function renderSvg(picture: Picture): Promise<string> {
  return satori(<Layout picture={picture} />, {
    width: shareWidth,
    height: shareHeight,
    fonts: [
      { name: 'Brand', data: bytesOf(barlow), weight: 900, style: 'normal' },
      { name: 'Text', data: bytesOf(barlowText), weight: 600, style: 'normal' },
      { name: 'Teletext', data: bytesOf(teletext), weight: 400, style: 'normal' },
    ],
  })
}

/** An SVG from `renderSvg` as PNG bytes. */
export async function drawPng(svg: string): Promise<Uint8Array> {
  await ensureReady()
  return new Resvg(svg, {
    fitTo: { mode: 'width', value: shareWidth },
    /* Only the outlines in the SVG: never a font of the machine drawing it. */
    font: { loadSystemFonts: false },
  })
    .render()
    .asPng()
}

/** A share picture, as PNG bytes. */
export async function renderPicture(picture: Picture): Promise<Uint8Array> {
  return drawPng(await renderSvg(picture))
}
