import { readableOn } from '@repo/design-tokens'

/*
 * The share card: a picture drawn from the same data as the message, for a
 * status or a chat where a picture travels better than text. It is the
 * celebration register (dark stage, volt accent, display type), as a recap
 * is. Only shapes and text are drawn, never a photo: a picture from another
 * origin would taint the canvas and it could no longer be saved.
 */

/** One row of a ranked list on the card: a team in the table, a player among the leaders. */
export type CardRow = { position: number; name: string; value: string }

export type CardSection =
  | { kind: 'rows'; title: string; rows: readonly CardRow[] }
  | { kind: 'matches'; title: string; matches: readonly { line: string; live: boolean }[] }

/** A team on its half of a pitch: where each starter stands, and who waits on the bench. */
export type CardTeam = {
  name: string
  colour: string | undefined
  formation: string
  /** In the team's own frame: `x` 0-100 from its left, `y` 0-100 from its goal to halfway. */
  places: readonly { x: number; y: number; name: string }[]
  /** Who waits, as one line ("Banco: ..."); absent with nobody there. */
  bench: string | undefined
}

export type ShareCard =
  | {
      kind: 'day'
      title: string
      subtitle: string
      summary?: string | undefined
      sections: readonly CardSection[]
      footer: string
    }
  | { kind: 'lineups'; title: string; subtitle: string; teams: readonly CardTeam[]; footer: string }

type Palette = {
  stage: string
  raised: string
  line: string
  text: string
  muted: string
  volt: string
  pitch: string
  stripe: string
  pitchLine: string
  display: string
  body: string
}

/** The tokens as the page has them now, so the card follows the design system. */
function paletteOf(): Palette {
  const root = getComputedStyle(document.documentElement)
  function token(name: string): string {
    return root.getPropertyValue(name).trim()
  }
  return {
    stage: token('--token-stage'),
    raised: token('--token-stage-raised'),
    line: token('--token-stage-line'),
    text: token('--token-on-stage'),
    muted: token('--token-on-stage-muted'),
    volt: token('--token-volt'),
    pitch: token('--token-pitch'),
    stripe: token('--token-pitch-stripe'),
    pitchLine: token('--token-pitch-line'),
    display: token('--font-display'),
    body: getComputedStyle(document.body).fontFamily,
  }
}

const width = 1080
const pad = 64

/** Shortens text to fit a width, with an ellipsis. */
function fit(context: CanvasRenderingContext2D, text: string, room: number): string {
  if (context.measureText(text).width <= room) return text
  let cut = text
  while (cut.length > 1 && context.measureText(`${cut}…`).width > room) cut = cut.slice(0, -1)
  return `${cut}…`
}

/** Draws in two passes: once to measure the height, once for real on a canvas that tall. */
type Draw = (context: CanvasRenderingContext2D, palette: Palette) => number

function header(card: ShareCard): Draw {
  return (context, palette) => {
    context.fillStyle = palette.volt
    context.fillRect(pad, pad, 96, 10)
    context.fillStyle = palette.text
    context.font = `700 76px ${palette.display}`
    context.textBaseline = 'top'
    context.fillText(fit(context, card.title.toUpperCase(), width - pad * 2), pad, pad + 36)
    context.fillStyle = palette.muted
    context.font = `500 34px ${palette.body}`
    context.fillText(fit(context, card.subtitle, width - pad * 2), pad, pad + 124)
    return pad + 190
  }
}

function daySections(card: Extract<ShareCard, { kind: 'day' }>, top: number): Draw {
  return (context, palette) => {
    let y = top
    if (card.summary !== undefined) {
      context.fillStyle = palette.volt
      context.font = `700 52px ${palette.display}`
      context.fillText(card.summary.toUpperCase(), pad, y)
      y += 84
    }
    for (const section of card.sections) {
      context.fillStyle = palette.muted
      context.font = `700 30px ${palette.body}`
      context.fillText(section.title.toUpperCase(), pad, y)
      y += 50
      const lines =
        section.kind === 'rows'
          ? section.rows.map((row) => ({
              left: `${row.position}`,
              name: row.name,
              value: row.value,
            }))
          : section.matches.map((match) => ({
              left: match.live ? '●' : '',
              name: match.line,
              value: '',
            }))
      lines.forEach((line, index) => {
        context.fillStyle = index % 2 === 0 ? palette.raised : palette.stage
        context.fillRect(pad, y, width - pad * 2, 60)
        context.font = `700 32px ${palette.display}`
        context.fillStyle = palette.volt
        context.fillText(line.left, pad + 20, y + 14)
        context.fillStyle = palette.text
        context.font = `500 32px ${palette.body}`
        const valueWidth = line.value === '' ? 0 : context.measureText(line.value).width + 24
        context.fillText(
          fit(context, line.name, width - pad * 2 - 100 - valueWidth),
          pad + 84,
          y + 14,
        )
        if (line.value !== '') {
          context.textAlign = 'right'
          context.font = `700 34px ${palette.display}`
          context.fillText(line.value, width - pad - 20, y + 13)
          context.textAlign = 'left'
        }
        y += 60
      })
      y += 40
    }
    return y
  }
}

function lineupSections(card: Extract<ShareCard, { kind: 'lineups' }>, top: number): Draw {
  return (context, palette) => {
    const columns = card.teams.length > 1 ? 2 : 1
    const gap = 32
    const pitchWidth = (width - pad * 2 - gap * (columns - 1)) / columns
    const pitchHeight = Math.round(pitchWidth * (columns === 1 ? 0.95 : 1.4))
    const benchHeight = card.teams.some((team) => team.bench !== undefined) ? 96 : 0
    const block = 64 + pitchHeight + benchHeight + gap
    card.teams.forEach((team, index) => {
      const left = pad + (index % columns) * (pitchWidth + gap)
      const y = top + Math.floor(index / columns) * block
      const shirt = team.colour ?? palette.muted
      /* The team's name over its pitch, its shirt as a dot. */
      context.fillStyle = shirt
      context.beginPath()
      context.arc(left + 14, y + 22, 14, 0, Math.PI * 2)
      context.fill()
      context.fillStyle = palette.text
      context.font = `700 40px ${palette.display}`
      const formationWidth = context.measureText(team.formation).width
      context.fillText(
        fit(context, team.name.toUpperCase(), pitchWidth - formationWidth - 60),
        left + 40,
        y,
      )
      context.fillStyle = palette.volt
      context.textAlign = 'right'
      context.fillText(team.formation, left + pitchWidth, y)
      context.textAlign = 'left'
      drawPitch(context, palette, team, shirt, left, y + 64, pitchWidth, pitchHeight)
      if (team.bench !== undefined) {
        context.fillStyle = palette.muted
        context.font = `500 26px ${palette.body}`
        context.fillText(fit(context, team.bench, pitchWidth), left, y + 64 + pitchHeight + 20)
      }
    })
    return top + Math.ceil(card.teams.length / columns) * block
  }
}

/** Half a pitch, its goal at the bottom, each starter a shirt with the name under it. */
function drawPitch(
  context: CanvasRenderingContext2D,
  palette: Palette,
  team: CardTeam,
  shirt: string,
  left: number,
  top: number,
  pitchWidth: number,
  pitchHeight: number,
) {
  const stripes = 6
  for (let index = 0; index < stripes; index++) {
    context.fillStyle = index % 2 === 0 ? palette.pitch : palette.stripe
    context.fillRect(left, top + (pitchHeight / stripes) * index, pitchWidth, pitchHeight / stripes)
  }
  context.strokeStyle = palette.pitchLine
  context.lineWidth = 3
  context.strokeRect(left + 8, top + 8, pitchWidth - 16, pitchHeight - 16)
  /* Halfway at the top, the box at the bottom. */
  context.beginPath()
  context.arc(left + pitchWidth / 2, top + 8, pitchWidth * 0.14, 0, Math.PI)
  context.stroke()
  const box = pitchWidth * 0.5
  context.strokeRect(
    left + (pitchWidth - box) / 2,
    top + pitchHeight - 8 - pitchHeight * 0.18,
    box,
    pitchHeight * 0.18,
  )

  const radius = Math.min(26, pitchWidth / 18)
  /* A name has the room between its neighbours on its line, so names never run into each other. */
  const perLine = new Map<number, number>()
  for (const place of team.places) perLine.set(place.y, (perLine.get(place.y) ?? 0) + 1)
  const widest = Math.max(1, ...perLine.values())
  const nameRoom = Math.min(pitchWidth / 3, (pitchWidth - 40) / widest - 16)
  const on = readableOn(shirt)
  /*
   * Each line its own row, evenly from the keeper up: a half drawn this small
   * has no room for lines that stand close.
   */
  const rows = [...new Set(team.places.map((place) => place.y))].sort((a, b) => a - b)
  const span = Math.max(1, rows.length - 1)
  for (const place of team.places) {
    const x = left + 20 + ((pitchWidth - 40) * place.x) / 100
    const y =
      top +
      pitchHeight -
      36 -
      radius -
      ((pitchHeight - 110 - radius * 2) * rows.indexOf(place.y)) / span
    context.fillStyle = shirt
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.fill()
    context.strokeStyle = on
    context.lineWidth = 3
    context.stroke()
    context.fillStyle = palette.text
    context.font = `600 ${Math.round(radius * 0.95)}px ${palette.body}`
    context.textAlign = 'center'
    context.fillText(fit(context, place.name, nameRoom), x, y + radius + 6)
    context.textAlign = 'left'
  }
}

function footer(card: ShareCard, top: number): Draw {
  return (context, palette) => {
    context.fillStyle = palette.line
    context.fillRect(pad, top, width - pad * 2, 2)
    context.fillStyle = palette.muted
    context.font = `500 28px ${palette.body}`
    context.fillText(fit(context, card.footer, width - pad * 2), pad, top + 28)
    return top + 28 + 40 + pad
  }
}

function body(card: ShareCard, top: number): Draw {
  return card.kind === 'day' ? daySections(card, top) : lineupSections(card, top)
}

/** The card as a PNG file, ready to share or save. */
export async function drawCard(card: ShareCard, name: string): Promise<File> {
  const palette = paletteOf()
  /* A font not yet used on the page would otherwise draw as the fallback. */
  await Promise.all([
    document.fonts.load(`700 76px ${palette.display}`),
    document.fonts.load(`500 32px ${palette.body}`),
  ])
  const scratch = document.createElement('canvas').getContext('2d')
  if (!scratch) throw new Error('No canvas')
  function layout(context: CanvasRenderingContext2D): number {
    const afterHeader = header(card)(context, palette)
    const afterBody = body(card, afterHeader)(context, palette)
    return footer(card, afterBody)(context, palette)
  }
  const height = Math.ceil(layout(scratch))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas')
  context.fillStyle = palette.stage
  context.fillRect(0, 0, width, height)
  layout(context)
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png')
  })
  if (!blob) throw new Error('No image')
  return new File([blob], name, { type: 'image/png' })
}
