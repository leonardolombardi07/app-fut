import { z } from 'zod'
import {
  CompetitionId,
  CourtId,
  GroupId,
  Instant,
  MatchEventId,
  MatchId,
  MediaFileId,
  MediaId,
  MediaNoteId,
  PlayerId,
  SessionId,
  VenueId,
  VenueMediaId,
  PersonId,
} from './ids'
import { Markdown } from './markdown'
import { MatchMinute, effectiveEvents, type Match, type MatchEvent, type PlayEvent } from './match'
import { can, type Standing } from './permissions'
import { isMinorOn } from './minor'
import { type Player } from './player'

/*
 * Photos and videos of a pelada or a championship (architecture.md section 24).
 *
 * Three things, kept apart:
 * - a media file is uploaded bytes, like an attachment or a photo;
 * - a media item is what people see: one file (and a poster frame for a
 *   video), where it belongs, what it shows, and what it is about in a match;
 * - a note is a pin on a place of the picture, and on a video a stretch of
 *   time, with a line of text. Notes are rows of their own, so two people
 *   annotating one video never overwrite each other.
 *
 * A media item points at the match and the lines of play it shows; the match
 * log never points at media. People add footage after the fact, often people
 * who may not edit the log, and one video may show several lines.
 */

/* ---------------------------------- Files ---------------------------------- */

export const MediaImageType = z.enum(['image/jpeg', 'image/png', 'image/webp'])
export type MediaImageType = z.infer<typeof MediaImageType>

/**
 * What browsers play. A QuickTime file plays only when it holds H.264, so the
 * client checks that the device can play a file before it is uploaded.
 */
export const MediaVideoType = z.enum(['video/mp4', 'video/webm', 'video/quicktime'])
export type MediaVideoType = z.infer<typeof MediaVideoType>

export const MediaFileType = z.union([MediaImageType, MediaVideoType])
export type MediaFileType = z.infer<typeof MediaFileType>

export function isVideoType(type: MediaFileType): type is MediaVideoType {
  return MediaVideoType.safeParse(type).success
}

/** Photos are shrunk on the device to this longest side: sharp on a large screen, light on a phone. */
export const mediaImagePixels = 2560

/** A shrunk photo or a poster frame is well under this. */
export const maxMediaImageBytes = 8 * 1024 * 1024

/** A few minutes of phone video. Longer footage belongs on a video site. */
export const maxMediaVideoBytes = 250 * 1024 * 1024

/** The longest video taken, in milliseconds: ten minutes. */
export const maxVideoMs = 10 * 60 * 1000

export function maxMediaBytes(type: MediaFileType): number {
  return isVideoType(type) ? maxMediaVideoBytes : maxMediaImageBytes
}

/**
 * Whose a file is: the group whose pelada or championship it was taken at, or
 * the venue it shows. It decides who may upload it and where it may be shown.
 */
export const MediaFileOwner = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('group'), groupId: GroupId }),
  z.object({ kind: z.literal('venue'), venueId: VenueId }),
])
export type MediaFileOwner = z.infer<typeof MediaFileOwner>

export function sameFileOwner(a: MediaFileOwner, b: MediaFileOwner): boolean {
  if (a.kind === 'group') return b.kind === 'group' && a.groupId === b.groupId
  return b.kind === 'venue' && a.venueId === b.venueId
}

export const MediaFile = z.object({
  id: MediaFileId,
  owner: MediaFileOwner,
  contentType: MediaFileType,
  /** In bytes. */
  size: z.number().int().positive().max(maxMediaVideoBytes),
  uploadedBy: PlayerId,
  at: Instant,
})
export type MediaFile = z.infer<typeof MediaFile>

/** The facts the client declares when it uploads; the server adds the size, who and when. */
export const MediaFileUpload = MediaFile.pick({ owner: true, contentType: true })
export type MediaFileUpload = z.infer<typeof MediaFileUpload>

/* ---------------------------------- Media ---------------------------------- */

/** Where a media item belongs: one pelada or one championship. */
export const MediaContext = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('session'), sessionId: SessionId }),
  z.object({ kind: z.literal('competition'), competitionId: CompetitionId }),
])
export type MediaContext = z.infer<typeof MediaContext>

/** The context a match belongs to: its pelada or its championship. */
export function mediaContextOf(match: Pick<Match, 'context'>): MediaContext {
  return match.context.kind === 'session'
    ? { kind: 'session', sessionId: match.context.sessionId }
    : { kind: 'competition', competitionId: match.context.competitionId }
}

export function sameMediaContext(a: MediaContext, b: MediaContext): boolean {
  if (a.kind === 'session') return b.kind === 'session' && a.sessionId === b.sessionId
  return b.kind === 'competition' && a.competitionId === b.competitionId
}

const pixels = z.number().int().min(1).max(16384)

/** A moment of a video, in milliseconds from its start. */
export const VideoTime = z.number().int().min(0).max(maxVideoMs).brand<'VideoTime'>()
export type VideoTime = z.infer<typeof VideoTime>

/** The file and what the device measured of it: what the viewer needs before the bytes arrive. */
export const MediaSource = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('image'), fileId: MediaFileId, width: pixels, height: pixels }),
  z.object({
    kind: z.literal('video'),
    fileId: MediaFileId,
    /** A frame taken by the device, shown before the video plays and in every list. */
    posterId: MediaFileId,
    width: pixels,
    height: pixels,
    durationMs: z.number().int().min(1).max(maxVideoMs),
  }),
])
export type MediaSource = z.infer<typeof MediaSource>
export type MediaKind = MediaSource['kind']

/** The files a source uses: its own and, for a video, its poster. */
export function filesOf(source: MediaSource): MediaFileId[] {
  return source.kind === 'video' ? [source.fileId, source.posterId] : [source.fileId]
}

/** The most lines one media item can show: a whole day's highlights. */
const maxMediaLines = 20

/**
 * A line of play the media shows, and where in a video it happens, if
 * someone said. Never guessed from the file.
 */
export const MediaLine = z.object({ eventId: MatchEventId, atMs: VideoTime.optional() })
export type MediaLine = z.infer<typeof MediaLine>

/** The match a media item is from. The minute is what someone said, never read from the file. */
export const MediaMatch = z.object({
  matchId: MatchId,
  minute: MatchMinute.optional(),
  lines: z
    .array(MediaLine)
    .max(maxMediaLines)
    .refine(
      (lines) => new Set(lines.map((line) => line.eventId)).size === lines.length,
      'A line is listed once',
    ),
})
export type MediaMatch = z.infer<typeof MediaMatch>

export const MediaTitle = z.string().trim().min(1).max(80)

/** People shown, at most two full sides of eleven and their benches. */
const maxMediaPlayers = 30

export const MediaPlayers = z
  .array(PlayerId)
  .max(maxMediaPlayers)
  .refine((ids) => new Set(ids).size === ids.length, 'A player is named once')

export const Media = z.object({
  id: MediaId,
  groupId: GroupId,
  context: MediaContext,
  source: MediaSource,
  title: MediaTitle.optional(),
  description: Markdown.optional(),
  match: MediaMatch.optional(),
  /** Who is in it. Never a minor (`mayBeTagged`). */
  players: MediaPlayers,
  /** The group's Player who put it up: joined away, the Player kept takes it over. */
  addedBy: PlayerId,
  addedAt: Instant,
  /** Taken down: kept so it can be put back, and shown nowhere. */
  removedAt: Instant.optional(),
})
export type Media = z.infer<typeof Media>

/**
 * Whether someone may be named in a photo or video. Minors may not, as they
 * may have no photo (`mayHavePhoto`): a picture of a group can still show
 * one, but nothing links it to them or puts it on their page.
 */
export function mayBeTagged(player: Pick<Player, 'ageBand' | 'adultFrom'>, at: Instant): boolean {
  return !isMinorOn(player, at)
}

/** Whether someone may change or take down a media item: who added it, and the organizers. */
export function mayEditMedia(
  standing: Standing,
  actor: PlayerId,
  media: Pick<Media, 'addedBy'>,
): boolean {
  return can(standing, 'media.manage') || (can(standing, 'media.add') && media.addedBy === actor)
}

/** Media still shown, newest first. */
export function shownMedia(rows: readonly Media[]): Media[] {
  return rows
    .filter((row) => row.removedAt === undefined)
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt) || b.id.localeCompare(a.id))
}

/* ---------------------------------- Notes ---------------------------------- */

/** A place on the picture, from 0 (left or top) to 1 (right or bottom) of its own frame. */
export const Fraction = z.number().min(0).max(1)

/** How long a note shows on a video when nobody said until when. */
const noteShownMs = 4000

export const maxNoteLength = 280

export const MediaNoteText = z.string().trim().min(1).max(maxNoteLength)

/** Where a note is and when it shows. On a photo, `from` and `until` are absent. */
const notePlace = {
  x: Fraction,
  y: Fraction,
  /** Absent: from the start. */
  from: VideoTime.optional(),
  /** Absent: `noteShownMs` after `from`, or the whole video when `from` is absent too. */
  until: VideoTime.optional(),
}

export const MediaNote = z
  .object({
    id: MediaNoteId,
    mediaId: MediaId,
    ...notePlace,
    text: MediaNoteText,
    author: PlayerId,
    at: Instant,
    removedAt: Instant.optional(),
  })
  .refine(spanIsOrdered, 'A note ends after it starts')
export type MediaNote = z.infer<typeof MediaNote>

export function spanIsOrdered(span: {
  from?: number | undefined
  until?: number | undefined
}): boolean {
  return span.from === undefined || span.until === undefined || span.until > span.from
}

/** When a note shows on a video, in milliseconds, or `null` for all of it. */
export function noteSpan(
  note: Pick<MediaNote, 'from' | 'until'>,
  durationMs: number,
): { from: number; until: number } | null {
  if (note.from === undefined && note.until === undefined) return null
  const from = note.from ?? 0
  return { from, until: Math.min(durationMs, note.until ?? from + noteShownMs) }
}

/** Whether a note shows at this moment of a video. On a photo every note shows. */
export function noteShowsAt(
  note: Pick<MediaNote, 'from' | 'until'>,
  ms: number,
  durationMs: number,
): boolean {
  const span = noteSpan(note, durationMs)
  return span === null || (ms >= span.from && ms < span.until)
}

/** A media item's notes still shown, in the order they appear: by time, then by when written. */
export function shownNotes(rows: readonly MediaNote[]): MediaNote[] {
  return rows
    .filter((row) => row.removedAt === undefined)
    .sort((a, b) => (a.from ?? 0) - (b.from ?? 0) || a.at.localeCompare(b.at))
}

export function mayEditNote(
  standing: Standing,
  actor: PlayerId,
  note: Pick<MediaNote, 'author'>,
): boolean {
  return can(standing, 'media.manage') || (can(standing, 'media.add') && note.author === actor)
}

/* ---------------------------- Media and the log ---------------------------- */

/**
 * The line an event id stands for now. An edit voids a line and appends its
 * new version in the same place (same time and sequence, `amendEvent`), so a
 * media item that pointed at the old version follows it. A line taken out with
 * no new version is gone: `undefined`.
 */
export function lineNow(
  events: readonly MatchEvent[],
  eventId: MatchEventId,
): PlayEvent | undefined {
  const original = events.find((event) => event.id === eventId)
  if (original === undefined) return undefined
  const standing = effectiveEvents(events)
  /* Itself when it still stands; else the line in its place now, however many times it was edited. */
  return (
    standing.find((event) => event.id === eventId) ??
    standing.find(
      (event) =>
        event.matchId === original.matchId &&
        event.at === original.at &&
        event.seq === original.seq,
    )
  )
}

/** A media item shown beside a line of play, and where in it the line happens. */
export type LineMedia = { media: Media; atMs: VideoTime | undefined }

/**
 * The media of one match, by the line of play they show, keyed by the line's
 * id as it is now. Media of the match that name no line are under `match`.
 */
export function mediaOfMatch(
  media: readonly Media[],
  events: readonly MatchEvent[],
  matchId: MatchId,
): { match: Media[]; byLine: Map<MatchEventId, LineMedia[]> } {
  const shown = shownMedia(media).filter((row) => row.match?.matchId === matchId)
  const byLine = new Map<MatchEventId, LineMedia[]>()
  for (const row of shown) {
    for (const line of row.match?.lines ?? []) {
      const now = lineNow(events, line.eventId)
      if (now === undefined) continue
      byLine.set(now.id, [...(byLine.get(now.id) ?? []), { media: row, atMs: line.atMs }])
    }
  }
  return { match: shown, byLine }
}

/* ------------------------------ A venue's media ----------------------------- */

export const VenueMediaCaption = z.string().trim().min(1).max(120)

/**
 * A photo or video of a venue itself: the place, or one of its courts. Apart
 * from a pelada's media on purpose: it shows no match and names no person, and
 * it is the venue's to show to anyone, not a group's to keep among its people.
 */
export const VenueMedia = z.object({
  id: VenueMediaId,
  venueId: VenueId,
  /** The court it shows. Absent: the place as a whole. */
  courtId: CourtId.optional(),
  source: MediaSource,
  caption: VenueMediaCaption.optional(),
  /** The Person who put it up. */
  addedBy: PersonId,
  addedAt: Instant,
  /** Taken down: kept so it can be put back, and shown nowhere. */
  removedAt: Instant.optional(),
})
export type VenueMedia = z.infer<typeof VenueMedia>

/** A venue's media still shown, newest first. */
export function shownVenueMedia(rows: readonly VenueMedia[]): VenueMedia[] {
  return rows
    .filter((row) => row.removedAt === undefined)
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt) || b.id.localeCompare(a.id))
}
