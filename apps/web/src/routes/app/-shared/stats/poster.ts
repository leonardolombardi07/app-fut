/*
 * A card as a picture: a 9:16 poster drawn on a canvas, the size a story
 * takes. Drawn by hand and not copied from the page, so it looks the same from
 * any screen and never depends on how the card happened to wrap. Colours and
 * faces come from the tokens the page already carries.
 */

/** What every poster says around its subject. */
type Frame = {
  /** The group's name, on top. */
  group: string
  /** The period, at the bottom. */
  period: string
  /** The product's name, at the bottom. */
  app: string
  title: string
}

/**
 * A face on a poster: the photo's address when there is one that may be
 * shown, else the initials on a disc. A photo that cannot be drawn (it fails
 * to load, or its server refuses to lend it to a canvas) falls back to them.
 */
export type PosterFace = { initials: string; photo?: string }

/** One place on the team poster's pitch. */
export type PosterPlace = { name: string; note: string; face?: PosterFace }

export type Poster = Frame &
  (
    | {
        kind: 'award'
        names: string
        value: string
        detail: string
        /** The players the card names, in its order; none for a team or a day. */
        faces?: readonly PosterFace[]
      }
    /** Lines from the attack down to the goal. */
    | { kind: 'team'; lines: readonly (readonly PosterPlace[])[]; detail: string }
    | {
        kind: 'duel'
        left: string
        right: string
        leftFace?: PosterFace
        rightFace?: PosterFace
        /** Statistics each is ahead in: "6-3". */
        score: string
        rows: readonly {
          label: string
          left: string
          right: string
          lead: 'left' | 'right' | 'none'
        }[]
        detail: string
      }
    | {
        kind: 'summary'
        name: string
        face?: PosterFace
        tiles: readonly { label: string; value: string; note: string }[]
        facts: readonly { label: string; value: string }[]
      }
  )

const width = 1080
const height = 1920
const margin = 72
const pad = 60
const left = margin + pad
const inner = width - 2 * left

type Palette = {
  stage: string
  line: string
  text: string
  muted: string
  volt: string
  pitch: string
  stripe: string
  pitchLine: string
}

type Faces = { stencil: string; teletext: string; body: string }

function token(styles: CSSStyleDeclaration, name: string): string {
  return styles.getPropertyValue(name).trim()
}

type Pen = {
  ctx: CanvasRenderingContext2D
  palette: Palette
  faces: Faces
  /** The photos that loaded, by address. */
  photos: ReadonlyMap<string, HTMLImageElement>
}

/** A face as a disc centred on (x, y): the photo cropped square to fill it, else the initials. */
function disc(pen: Pen, face: PosterFace, x: number, y: number, radius: number): void {
  const { ctx, palette } = pen
  const photo = face.photo === undefined ? undefined : pen.photos.get(face.photo)
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.closePath()
  if (photo === undefined) {
    ctx.fillStyle = palette.line
    ctx.fill()
    ctx.fillStyle = palette.text
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    stencil(pen, Math.round(radius * 0.8))
    ctx.fillText(face.initials.toUpperCase(), x, y + radius * 0.04)
  } else {
    ctx.clip()
    const side = Math.min(photo.naturalWidth, photo.naturalHeight)
    ctx.drawImage(
      photo,
      (photo.naturalWidth - side) / 2,
      (photo.naturalHeight - side) / 2,
      side,
      side,
      x - radius,
      y - radius,
      radius * 2,
      radius * 2,
    )
  }
  ctx.restore()
  ctx.strokeStyle = palette.line
  ctx.lineWidth = Math.max(3, radius * 0.05)
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.stroke()
}

/** Every photo the poster shows, loaded; those that fail are left out. */
async function loadPhotos(poster: Poster): Promise<Map<string, HTMLImageElement>> {
  const faces: (PosterFace | undefined)[] =
    poster.kind === 'award'
      ? [...(poster.faces ?? [])]
      : poster.kind === 'team'
        ? poster.lines.flat().map((place) => place.face)
        : poster.kind === 'duel'
          ? [poster.leftFace, poster.rightFace]
          : [poster.face]
  const addresses = [
    ...new Set(faces.flatMap((face) => (face?.photo === undefined ? [] : [face.photo]))),
  ]
  const loaded = await Promise.all(
    addresses.map(async (address) => {
      const image = new Image()
      /* Lent to the canvas, or the picture could not be exported at all. */
      image.crossOrigin = 'anonymous'
      image.src = address
      try {
        await image.decode()
        return [[address, image] as const]
      } catch {
        return []
      }
    }),
  )
  return new Map(loaded.flat())
}

function stencil(pen: Pen, size: number): void {
  pen.ctx.font = `900 ${String(size)}px ${pen.faces.stencil}`
}

function teletext(pen: Pen, size: number): void {
  pen.ctx.font = `${String(size)}px ${pen.faces.teletext}`
}

function body(pen: Pen, size: number, weight = 400): void {
  pen.ctx.font = `${String(weight)} ${String(size)}px ${pen.faces.body}`
}

/** Words into lines no wider than `max`, in the font already set. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line === '' ? word : `${line} ${word}`
    if (line !== '' && ctx.measureText(next).width > max) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line !== '') lines.push(line)
  return lines
}

/** The text cut with an ellipsis to fit `max`, in the font already set. */
function clip(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

/**
 * The largest size from `from` down to `least` at which the text, set by
 * `face`, wraps into `maxLines` or fewer with no word wider than the room.
 */
function fit(
  pen: Pen,
  face: (pen: Pen, size: number) => void,
  text: string,
  room: number,
  from: number,
  least: number,
  maxLines: number,
): { size: number; lines: string[] } {
  for (let size = from; size > least; size -= 4) {
    face(pen, size)
    const lines = wrap(pen.ctx, text, room)
    const widest = Math.max(0, ...lines.map((line) => pen.ctx.measureText(line).width))
    if (lines.length <= maxLines && widest <= room) return { size, lines }
  }
  face(pen, least)
  return {
    size: least,
    lines: wrap(pen.ctx, text, room)
      .slice(0, maxLines)
      .map((line) => clip(pen.ctx, line, room)),
  }
}

/** Draws lines downwards from `top` and returns where the next thing starts. */
function block(
  pen: Pen,
  lines: readonly string[],
  top: number,
  size: number,
  colour: string,
  leading = 1,
): number {
  pen.ctx.fillStyle = colour
  pen.ctx.textAlign = 'left'
  pen.ctx.textBaseline = 'top'
  let y = top
  for (const line of lines) {
    pen.ctx.fillText(line, left, y)
    y += size * leading
  }
  return y
}

function frame(pen: Pen, poster: Frame): number {
  const { ctx, palette } = pen
  ctx.fillStyle = palette.stage
  ctx.fillRect(0, 0, width, height)
  /* The stage card: a hard volt shadow behind it, as on the screen. */
  const shadow = 20
  ctx.fillStyle = palette.volt
  ctx.fillRect(margin + shadow, margin + shadow, width - 2 * margin, height - 2 * margin)
  ctx.fillStyle = palette.stage
  ctx.fillRect(margin, margin, width - 2 * margin, height - 2 * margin)
  /* Broadcast scanlines. */
  ctx.globalAlpha = 0.04
  ctx.fillStyle = palette.text
  for (let y = margin; y < height - margin; y += 8) {
    ctx.fillRect(margin, y, width - 2 * margin, 2)
  }
  ctx.globalAlpha = 1
  ctx.strokeStyle = palette.line
  ctx.lineWidth = 4
  ctx.strokeRect(margin, margin, width - 2 * margin, height - 2 * margin)

  /* Bottom: the period on the left, the product on the right. */
  const foot = height - margin - pad
  ctx.fillStyle = palette.line
  ctx.fillRect(left, foot - 96, inner, 4)
  ctx.textBaseline = 'alphabetic'
  stencil(pen, 60)
  ctx.fillStyle = palette.volt
  ctx.textAlign = 'right'
  const app = poster.app.toUpperCase()
  ctx.fillText(app, left + inner, foot)
  const taken = ctx.measureText(app).width + 40
  teletext(pen, 52)
  ctx.fillStyle = palette.muted
  ctx.textAlign = 'left'
  ctx.fillText(clip(ctx, poster.period.toUpperCase(), inner - taken), left, foot - 4)

  /* Top: the group, then what the poster is about. */
  teletext(pen, 56)
  let y = block(
    pen,
    [clip(ctx, poster.group.toUpperCase(), inner)],
    margin + pad,
    56,
    palette.muted,
  )
  y += 28
  const title = fit(pen, teletext, poster.title.toUpperCase(), inner, 104, 64, 2)
  teletext(pen, title.size)
  return block(pen, title.lines, y, title.size, palette.volt, 0.9) + 40
}

/** Where the body ends: above the rule over the footer. */
const bottom = height - margin - pad - 96 - 48

function award(pen: Pen, poster: Extract<Poster, { kind: 'award' }>, top: number): void {
  const { ctx, palette } = pen
  /* The number stands on the footer, the explanation above it, the names on top. */
  body(pen, 44)
  const detail = wrap(ctx, poster.detail, inner).slice(0, 4)
  const detailTop = bottom - detail.length * 44 * 1.3
  block(pen, detail, detailTop, 44, palette.muted, 1.3)

  const value = fit(pen, stencil, poster.value, inner, 380, 120, 1)
  stencil(pen, value.size)
  ctx.fillStyle = palette.volt
  ctx.textAlign = 'left'
  /* By its bottom, so a letter's tail never reaches the explanation. */
  ctx.textBaseline = 'bottom'
  const valueBottom = detailTop - 16
  ctx.fillText(value.lines[0] ?? '', left, valueBottom)

  /* The faces on top, in a row: large for one or two, smaller for a group. */
  const faces = (poster.faces ?? []).slice(0, 4)
  let namesTop = top
  if (faces.length > 0) {
    const gap = 24
    const radius = Math.min(
      faces.length <= 2 ? 130 : 96,
      (inner - gap * (faces.length - 1)) / faces.length / 2,
    )
    faces.forEach((face, index) => {
      disc(pen, face, left + radius + index * (radius * 2 + gap), top + radius, radius)
    })
    namesTop = top + radius * 2 + 40
  }

  /* The names take what is left: as large as fits the room, in width and in height. */
  const room = valueBottom - value.size - 24 - namesTop
  const text = poster.names.toUpperCase()
  let names = fit(pen, stencil, text, inner, 64, 64, Math.max(1, Math.floor(room / 61)))
  for (let size = 260; size > 64; size -= 6) {
    stencil(pen, size)
    const lines = wrap(ctx, text, inner)
    const widest = Math.max(0, ...lines.map((line) => ctx.measureText(line).width))
    if (widest <= inner && lines.length * size * 0.95 <= room) {
      names = { size, lines }
      break
    }
  }
  stencil(pen, names.size)
  block(pen, names.lines, namesTop, names.size, palette.text, 0.95)
}

function team(pen: Pen, poster: Extract<Poster, { kind: 'team' }>, top: number): void {
  const { ctx, palette } = pen
  /* The rule is the point of the poster: it shrinks before it is cut. */
  const rule = fit(pen, body, poster.detail, inner, 40, 30, 6)
  body(pen, rule.size)
  const detailTop = bottom - rule.lines.length * rule.size * 1.3
  block(pen, rule.lines, detailTop, rule.size, palette.muted, 1.3)

  const pitchBottom = detailTop - 40
  const tall = pitchBottom - top
  /* Mown bands across the pitch. */
  const bands = 8
  for (let band = 0; band < bands; band++) {
    ctx.fillStyle = band % 2 === 0 ? palette.pitch : palette.stripe
    ctx.fillRect(left, top + (tall / bands) * band, inner, tall / bands + 1)
  }
  ctx.strokeStyle = palette.pitchLine
  ctx.lineWidth = 5
  ctx.strokeRect(left + 16, top + 16, inner - 32, tall - 16)
  ctx.beginPath()
  ctx.arc(left + inner / 2, top + 16, 110, 0, Math.PI)
  ctx.stroke()
  ctx.strokeRect(left + inner * 0.2, pitchBottom - tall * 0.07, inner * 0.6, tall * 0.07)

  const rows = poster.lines.filter((line) => line.length > 0)
  const rowHeight = (tall - 60) / Math.max(1, rows.length)
  rows.forEach((row, rowIndex) => {
    const cell = (inner - 40) / row.length
    const centre = top + 40 + rowHeight * rowIndex + rowHeight / 2
    /* The face above the name; the pair is centred on the row. */
    const radius = Math.max(24, Math.min(80, rowHeight * 0.27, cell / 2 - 16))
    const hasFace = row.some((place) => place.face !== undefined)
    const middle = hasFace ? centre + radius * 0.7 : centre
    row.forEach((place, index) => {
      const x = left + 20 + cell * index + cell / 2
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      /* A full name takes two lines before it loses letters. */
      const name = fit(
        pen,
        stencil,
        place.name.toUpperCase(),
        cell - 16,
        hasFace ? 56 : 68,
        hasFace ? 36 : 44,
        2,
      )
      if (place.face !== undefined) {
        const nameTop = middle - (name.lines.length - 1) * name.size * 0.95 - name.size * 0.78
        disc(pen, place.face, x, nameTop - 12 - radius, radius)
      }
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      stencil(pen, name.size)
      ctx.fillStyle = palette.text
      name.lines.forEach((line, lineIndex) => {
        ctx.fillText(line, x, middle - (name.lines.length - 1 - lineIndex) * name.size * 0.95)
      })
      if (place.note !== '') {
        teletext(pen, 44)
        const note = clip(ctx, place.note, cell - 16)
        const noteWidth = ctx.measureText(note).width + 28
        ctx.fillStyle = palette.stage
        ctx.fillRect(x - noteWidth / 2, middle + 14, noteWidth, 50)
        ctx.fillStyle = palette.volt
        ctx.fillText(note, x, middle + 52)
      }
    })
  })
}

function summary(pen: Pen, poster: Extract<Poster, { kind: 'summary' }>, top: number): void {
  const { ctx, palette } = pen
  /* The face on the left, the name beside it, centred on it. */
  const radius = poster.face === undefined ? 0 : 110
  const nameLeft = poster.face === undefined ? 0 : radius * 2 + 40
  const name = fit(pen, stencil, poster.name.toUpperCase(), inner - nameLeft, 160, 80, 2)
  const nameHeight = name.lines.length * name.size * 0.95
  const headHeight = Math.max(radius * 2, nameHeight)
  if (poster.face !== undefined) disc(pen, poster.face, left + radius, top + headHeight / 2, radius)
  stencil(pen, name.size)
  ctx.fillStyle = palette.text
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  name.lines.forEach((line, index) => {
    ctx.fillText(
      line,
      left + nameLeft,
      top + (headHeight - nameHeight) / 2 + index * name.size * 0.95,
    )
  })
  let y = top + headHeight + 36

  const columns = 2
  const gap = 24
  const tileWidth = (inner - gap * (columns - 1)) / columns
  const tileHeight = 204
  poster.tiles.slice(0, 6).forEach((tile, index) => {
    const x = left + (index % columns) * (tileWidth + gap)
    const tileTop = y + Math.floor(index / columns) * (tileHeight + gap)
    ctx.strokeStyle = palette.line
    ctx.lineWidth = 4
    ctx.strokeRect(x, tileTop, tileWidth, tileHeight)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    teletext(pen, 44)
    ctx.fillStyle = palette.muted
    ctx.fillText(clip(ctx, tile.label.toUpperCase(), tileWidth - 48), x + 24, tileTop + 16)
    const value = fit(pen, stencil, tile.value, tileWidth - 48, 100, 64, 1)
    stencil(pen, value.size)
    ctx.fillStyle = palette.volt
    ctx.fillText(value.lines[0] ?? '', x + 24, tileTop + 58)
    body(pen, 34)
    ctx.fillStyle = palette.text
    ctx.fillText(clip(ctx, tile.note, tileWidth - 48), x + 24, tileTop + tileHeight - 48)
  })
  y += Math.ceil(Math.min(6, poster.tiles.length) / columns) * (tileHeight + gap) + 24

  for (const fact of poster.facts) {
    if (y + 84 > bottom) break
    teletext(pen, 38)
    y = block(pen, [clip(ctx, fact.label.toUpperCase(), inner)], y, 38, palette.volt)
    body(pen, 40, 600)
    y = block(pen, [clip(ctx, fact.value, inner)], y + 2, 40, palette.text) + 18
  }
}

function duel(pen: Pen, poster: Extract<Poster, { kind: 'duel' }>, from: number): void {
  let top = from
  const { ctx, palette } = pen
  const rule = fit(pen, body, poster.detail, inner, 38, 30, 3)
  body(pen, rule.size)
  const detailTop = bottom - rule.lines.length * rule.size * 1.3
  block(pen, rule.lines, detailTop, rule.size, palette.muted, 1.3)

  /* A face and a name on each edge, the count between them below. */
  if (poster.leftFace !== undefined || poster.rightFace !== undefined) {
    const radius = 110
    if (poster.leftFace !== undefined)
      disc(pen, poster.leftFace, left + radius, top + radius, radius)
    if (poster.rightFace !== undefined) {
      disc(pen, poster.rightFace, left + inner - radius, top + radius, radius)
    }
    top += radius * 2 + 32
  }
  const half = (inner - 40) / 2
  const leftName = fit(pen, stencil, poster.left.toUpperCase(), half, 120, 60, 2)
  const rightName = fit(pen, stencil, poster.right.toUpperCase(), half, 120, 60, 2)
  const size = Math.min(leftName.size, rightName.size)
  stencil(pen, size)
  ctx.fillStyle = palette.text
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  wrap(ctx, poster.left.toUpperCase(), half)
    .slice(0, 2)
    .forEach((line, index) => {
      ctx.fillText(clip(ctx, line, half), left, top + index * size * 0.95)
    })
  ctx.textAlign = 'right'
  wrap(ctx, poster.right.toUpperCase(), half)
    .slice(0, 2)
    .forEach((line, index) => {
      ctx.fillText(clip(ctx, line, half), left + inner, top + index * size * 0.95)
    })
  let y = top + 2 * size * 0.95 + 8
  stencil(pen, 200)
  ctx.fillStyle = palette.volt
  ctx.textAlign = 'center'
  ctx.fillText(poster.score, left + inner / 2, y)
  y += 200 + 16

  const rowHeight = Math.min(84, (detailTop - 32 - y) / Math.max(1, poster.rows.length))
  for (const row of poster.rows) {
    ctx.fillStyle = palette.line
    ctx.fillRect(left, y, inner, 2)
    ctx.textBaseline = 'middle'
    const middle = y + rowHeight / 2
    teletext(pen, Math.min(40, rowHeight * 0.5))
    ctx.fillStyle = palette.muted
    ctx.textAlign = 'center'
    ctx.fillText(clip(ctx, row.label.toUpperCase(), inner - 360), left + inner / 2, middle)
    stencil(pen, Math.min(60, rowHeight * 0.72))
    ctx.textAlign = 'left'
    ctx.fillStyle = row.lead === 'left' ? palette.volt : palette.text
    ctx.fillText(row.left, left, middle)
    ctx.textAlign = 'right'
    ctx.fillStyle = row.lead === 'right' ? palette.volt : palette.text
    ctx.fillText(row.right, left + inner, middle)
    y += rowHeight
  }
}

/** The poster as a PNG, or `undefined` where a canvas cannot be drawn. */
export async function renderPoster(poster: Poster): Promise<Blob | undefined> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const styles = getComputedStyle(document.documentElement)
  const faces: Faces = {
    stencil: token(styles, '--font-stencil'),
    teletext: token(styles, '--font-teletext'),
    body: getComputedStyle(document.body).fontFamily,
  }
  /* A canvas falls back in silence when a face has not arrived yet. */
  await Promise.all([
    document.fonts.load(`900 100px ${faces.stencil}`),
    document.fonts.load(`100px ${faces.teletext}`),
  ]).catch(() => undefined)
  const photos = await loadPhotos(poster)
  const pen: Pen = {
    ctx,
    faces,
    photos,
    palette: {
      stage: token(styles, '--token-stage'),
      line: token(styles, '--token-stage-line'),
      text: token(styles, '--token-on-stage'),
      muted: token(styles, '--token-on-stage-muted'),
      volt: token(styles, '--token-volt'),
      pitch: token(styles, '--token-pitch'),
      stripe: token(styles, '--token-pitch-stripe'),
      pitchLine: token(styles, '--token-pitch-line'),
    },
  }
  const top = frame(pen, poster)
  switch (poster.kind) {
    case 'award':
      award(pen, poster, top)
      break
    case 'team':
      team(pen, poster, top)
      break
    case 'duel':
      duel(pen, poster, top)
      break
    case 'summary':
      summary(pen, poster, top)
  }
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob ?? undefined)
    }, 'image/png')
  })
}
