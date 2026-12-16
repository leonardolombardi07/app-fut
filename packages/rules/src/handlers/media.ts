/* The handlers of this area and what only they use (C22.8 step 8), moved from `backend.ts` as they were. */
import {
  filesOf,
  type GroupId,
  isVideoType,
  lineNow,
  mayBeTagged,
  mayEditMedia,
  mayEditNote,
  type Media,
  type MediaContext,
  mediaContextOf,
  type MediaFileId,
  type MediaId,
  type MediaMatch,
  type MediaNote,
  type MediaNoteId,
  type PlayerId,
  sameFileOwner,
  sameMediaContext,
  spanIsOrdered,
  PersonId,
} from '@repo/domain'
import {
  actingIn,
  allow,
  type Context,
  found,
  type Handlers,
  refuse,
  signedIn,
  standingOf,
} from './shared'

/** The group a pelada or championship belongs to. A championship with no group takes no media. */
function mediaGroup(ctx: Context, context: MediaContext): GroupId {
  if (context.kind === 'session') {
    return found(ctx.db.get('sessions', context.sessionId), 'Session').groupId
  }
  const competition = found(ctx.db.get('competitions', context.competitionId), 'Competition')
  return competition.groupId ?? refuse('forbidden', 'This championship has no group')
}

/** A file uploaded to this group, of the kind asked, and on no other media item. */
function mediaFileOf(
  ctx: Context,
  groupId: GroupId,
  fileId: MediaFileId,
  kind: 'image' | 'video',
): void {
  const file = found(ctx.db.get('mediaFiles', fileId), 'Media file')
  if (!sameFileOwner(file.owner, { kind: 'group', groupId })) {
    refuse('invalid', 'A file of another group')
  }
  if (isVideoType(file.contentType) !== (kind === 'video')) refuse('invalid', `Not a ${kind}`)
  const taken = ctx.db.rows('media').some((row) => filesOf(row.source).includes(fileId))
  if (taken) refuse('conflict', 'This file is already shown', { id: 'alreadySaved' })
}

/** The match is of this pelada or championship, and every line named is a line of play of it. */
function mediaMatchOf(ctx: Context, context: MediaContext, link: MediaMatch): void {
  const match = found(ctx.db.get('matches', link.matchId), 'Match')
  if (!sameMediaContext(mediaContextOf(match), context)) {
    refuse('invalid', 'A match of somewhere else')
  }
  const events = ctx.db.rows('matchEvents').filter((event) => event.matchId === match.id)
  for (const line of link.lines) {
    if (lineNow(events, line.eventId) === undefined) refuse('invalid', 'Not a line of this match')
  }
}

/** Everyone named exists and may be named: never a minor. */
function mediaPlayersOf(ctx: Context, players: readonly PlayerId[]): void {
  for (const id of players) {
    const player = found(ctx.db.get('players', id), 'Player')
    if (!mayBeTagged(player, ctx.now)) refuse('invalid', 'A minor is never named in media')
  }
}

/** A media item the actor may change: theirs, or any for an organizer. */
function editableMedia(ctx: Context, mediaId: MediaId): Media {
  const media = found(ctx.db.get('media', mediaId), 'Media')
  const actor = actingIn(ctx, media.groupId)
  if (!mayEditMedia(standingOf(ctx, media.groupId, signedIn(ctx)), PersonId.parse(actor), media)) {
    refuse('forbidden', 'Not your media')
  }
  return media
}

function editableNote(ctx: Context, noteId: MediaNoteId): { note: MediaNote; media: Media } {
  const note = found(ctx.db.get('mediaNotes', noteId), 'Note')
  const media = found(ctx.db.get('media', note.mediaId), 'Media')
  const actor = actingIn(ctx, media.groupId)
  if (!mayEditNote(standingOf(ctx, media.groupId, signedIn(ctx)), actor, note)) {
    refuse('forbidden', 'Not your note')
  }
  return { note, media }
}

/** A note's times fall inside its video, and a photo's note has none. */
function noteFits(
  media: Media,
  span: { from?: number | undefined; until?: number | undefined },
): void {
  if (media.source.kind === 'image') {
    if (span.from !== undefined || span.until !== undefined) {
      refuse('invalid', 'A photo has no time')
    }
    return
  }
  const { durationMs } = media.source
  if ((span.from ?? 0) > durationMs || (span.until ?? 0) > durationMs) {
    refuse('invalid', 'Past the end of the video')
  }
  if (!spanIsOrdered(span)) refuse('invalid', 'A note ends after it starts')
}

/** The handlers of this area, spread into `handlers` in `backend.ts`. */
export const mediaHandlers = {
  addMedia(ctx, input) {
    const groupId = mediaGroup(ctx, input.context)
    const actor = allow(ctx, groupId, 'media.add')
    if (ctx.db.get('media', input.mediaId))
      refuse('conflict', 'This media id is taken', { id: 'alreadySaved' })
    mediaFileOf(ctx, groupId, input.source.fileId, input.source.kind)
    if (input.source.kind === 'video') mediaFileOf(ctx, groupId, input.source.posterId, 'image')
    if (input.match !== undefined) mediaMatchOf(ctx, input.context, input.match)
    mediaPlayersOf(ctx, input.players)
    const { mediaId, ...rest } = input
    ctx.db.put('media', {
      ...rest,
      id: mediaId,
      groupId,
      addedBy: PersonId.parse(actor),
      addedAt: ctx.now,
    })
  },
  editMedia(ctx, input) {
    const media = editableMedia(ctx, input.mediaId)
    if (input.match !== undefined && input.match !== null) {
      mediaMatchOf(ctx, media.context, input.match)
    }
    if (input.players !== undefined) mediaPlayersOf(ctx, input.players)
    const { title, description, match, players } = input
    const next: Media = { ...media, ...(players === undefined ? {} : { players }) }
    if (title === null) delete next.title
    else if (title !== undefined) next.title = title
    if (description === null) delete next.description
    else if (description !== undefined) next.description = description
    if (match === null) delete next.match
    else if (match !== undefined) next.match = match
    ctx.db.put('media', next)
  },
  removeMedia(ctx, input) {
    const media = editableMedia(ctx, input.mediaId)
    if (media.removedAt === undefined) ctx.db.put('media', { ...media, removedAt: ctx.now })
  },
  restoreMedia(ctx, input) {
    const media = { ...editableMedia(ctx, input.mediaId) }
    delete media.removedAt
    ctx.db.put('media', media)
  },
  addMediaNote(ctx, input) {
    const media = found(ctx.db.get('media', input.mediaId), 'Media')
    const actor = allow(ctx, media.groupId, 'media.add')
    if (media.removedAt !== undefined)
      refuse('conflict', 'This media was taken down', { id: 'gone' })
    if (ctx.db.get('mediaNotes', input.noteId))
      refuse('conflict', 'This note id is taken', { id: 'alreadySaved' })
    noteFits(media, input)
    const { noteId, ...note } = input
    ctx.db.put('mediaNotes', { ...note, id: noteId, author: actor, at: ctx.now })
  },
  editMediaNote(ctx, input) {
    const { note, media } = editableNote(ctx, input.noteId)
    const { from, until, x, y, text } = input
    const next: MediaNote = { ...note }
    if (x !== undefined) next.x = x
    if (y !== undefined) next.y = y
    if (text !== undefined) next.text = text
    if (from === null) delete next.from
    else if (from !== undefined) next.from = from
    if (until === null) delete next.until
    else if (until !== undefined) next.until = until
    noteFits(media, next)
    ctx.db.put('mediaNotes', next)
  },
  removeMediaNote(ctx, input) {
    const { note } = editableNote(ctx, input.noteId)
    if (note.removedAt === undefined) ctx.db.put('mediaNotes', { ...note, removedAt: ctx.now })
  },
  restoreMediaNote(ctx, input) {
    const note = { ...editableNote(ctx, input.noteId).note }
    delete note.removedAt
    ctx.db.put('mediaNotes', note)
  },
} satisfies Handlers
