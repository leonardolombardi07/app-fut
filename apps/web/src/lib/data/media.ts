import {
  MediaFileId,
  MediaId,
  MediaImageType,
  MediaNoteId,
  MediaVideoType,
  maxMediaImageBytes,
  maxMediaVideoBytes,
  maxVideoMs,
  mediaImagePixels,
  shownMedia,
  type CommandInput,
  type GroupId,
  type Markdown,
  type Media,
  type MediaContext,
  type MediaFileOwner,
  type MediaFileType,
  type MediaMatch,
  type MediaNote,
  type MediaSource,
  type MatchId,
  type PlayerId,
  type VideoTime,
} from '@repo/domain'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { api, ensureBackend } from './backend'
import { newId } from './clock'
import { collections, refresh } from './collections'
import { useReady } from './ready'
import { reportFailure } from './errors'
import { remember, sameValue } from './history'
import { reportStale, send } from './send'

/*
 * Photos and videos of a pelada or a championship (architecture.md section 24).
 * A file is prepared on the device (a photo shrunk, a video checked and given
 * a poster frame), uploaded, and only then put on the media by a command, so
 * a command never carries bytes. Every change is confirmed first and undoable.
 */

/* ---------------------------------- Reads ---------------------------------- */

/**
 * The media still shown of a pelada or championship, newest first. The live
 * query is narrowed to its group; the context is picked out here.
 */
export function useMediaOf(groupId: GroupId, context: MediaContext): Media[] {
  useReady('media')
  const { data } = useLiveQuery((q) =>
    q.from({ row: collections().media }).where(({ row }) => eq(row.groupId, groupId)),
  )
  const kind = context.kind
  const id = context.kind === 'session' ? context.sessionId : context.competitionId
  return useMemo(
    () =>
      shownMedia(
        data.filter(
          (row) =>
            row.context.kind === kind &&
            (row.context.kind === 'session' ? row.context.sessionId : row.context.competitionId) ===
              id,
        ),
      ),
    [data, kind, id],
  )
}

/** The media still shown of one match, newest first. */
export function useMediaOfMatch(groupId: GroupId, matchId: MatchId): Media[] {
  useReady('media')
  const { data } = useLiveQuery((q) =>
    q.from({ row: collections().media }).where(({ row }) => eq(row.groupId, groupId)),
  )
  return useMemo(
    () => shownMedia(data.filter((row) => row.match?.matchId === matchId)),
    [data, matchId],
  )
}

/** The notes of one media item, removed ones included: callers use `shownNotes`. */
export function useMediaNotes(mediaId: MediaId | undefined): MediaNote[] {
  useReady('mediaNotes')
  const { data } = useLiveQuery((q) =>
    q.from({ row: collections().mediaNotes }).where(({ row }) => eq(row.mediaId, mediaId ?? '')),
  )
  return useMemo(() => (mediaId === undefined ? [] : data), [data, mediaId])
}

/** How many notes each media item has, for the badges of a gallery. */
export function useNoteCounts(): Map<MediaId, number> {
  useReady('mediaNotes')
  const { data } = useLiveQuery((q) => q.from({ row: collections().mediaNotes }))
  return useMemo(() => {
    const counts = new Map<MediaId, number>()
    for (const note of data) {
      if (note.removedAt !== undefined) continue
      counts.set(note.mediaId, (counts.get(note.mediaId) ?? 0) + 1)
    }
    return counts
  }, [data])
}

/** Where a media file is read from. Immutable: a new picture is a new id. */
export function mediaUrl(id: MediaFileId): string {
  return api.mediaUrl(id)
}

/** Where a team's own picture is read from, if it has one. */
export function teamPicture(team: { avatar?: MediaFileId | undefined }): string | undefined {
  return team.avatar === undefined ? undefined : mediaUrl(team.avatar)
}

/** Where a group's own picture is read from, if it has one. Kept like a team's. */
export const groupPicture = teamPicture

/** The picture a list shows for a media item: the photo, or a video's poster. */
export function thumbnailOf(source: MediaSource): MediaFileId {
  return source.kind === 'video' ? source.posterId : source.fileId
}

/* ------------------------------- Preparation ------------------------------- */

/** What the file pickers offer. */
export const mediaAccept = [
  ...MediaImageType.options,
  ...MediaVideoType.options,
  '.mov',
  '.mp4',
  '.webm',
  'image/heic',
].join(',')

export type MediaProblem = 'type' | 'size' | 'unplayable' | 'long' | 'failed'

/** A file made ready on the device, with what the viewer needs to know of it. */
export type PreparedMedia =
  | { kind: 'image'; bytes: Blob; contentType: MediaFileType; width: number; height: number }
  | {
      kind: 'video'
      bytes: Blob
      contentType: MediaFileType
      width: number
      height: number
      durationMs: number
      poster: Blob
    }

/** Some systems give a video no type; its extension says what it is. */
function typeOf(file: File): string {
  if (file.type !== '') return file.type
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension === 'mov') return 'video/quicktime'
  if (extension === 'mp4' || extension === 'm4v') return 'video/mp4'
  if (extension === 'webm') return 'video/webm'
  return ''
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', quality)
  })
}

async function prepareImage(file: File): Promise<PreparedMedia | MediaProblem> {
  let bitmap: ImageBitmap
  try {
    /* Upright, whatever the camera wrote in the file. */
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return 'type'
  }
  const scale = Math.min(1, mediaImagePixels / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)
  const type = MediaImageType.safeParse(file.type)
  /* Small enough already: kept as it is, so nothing is lost. */
  if (scale === 1 && type.success && file.size <= maxMediaImageBytes / 4) {
    bitmap.close()
    return { kind: 'image', bytes: file, contentType: type.data, width, height }
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const blob = await toBlob(canvas, 0.86)
  if (!blob) return 'failed'
  if (blob.size > maxMediaImageBytes) return 'size'
  return { kind: 'image', bytes: blob, contentType: 'image/jpeg', width, height }
}

/** Resolves once the element fired `event`, or `false` on an error or after a while. */
function waitFor(video: HTMLVideoElement, event: 'loadeddata' | 'seeked'): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      finish(false)
    }, 15_000)
    function finish(ok: boolean) {
      window.clearTimeout(timer)
      video.removeEventListener(event, done)
      video.removeEventListener('error', failed)
      resolve(ok)
    }
    function done() {
      finish(true)
    }
    function failed() {
      finish(false)
    }
    video.addEventListener(event, done)
    video.addEventListener('error', failed)
  })
}

/**
 * A video is kept as it was shot: the device cannot re-encode it. It is
 * played here first, so a file this browser cannot show (an iPhone's HEVC on
 * a PC) is refused now rather than uploaded and shown to nobody.
 */
async function prepareVideo(
  file: File,
  type: MediaFileType,
): Promise<PreparedMedia | MediaProblem> {
  if (file.size > maxMediaVideoBytes) return 'size'
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = url
  try {
    if (!(await waitFor(video, 'loadeddata')) || video.videoWidth === 0) return 'unplayable'
    const durationMs = Math.round(video.duration * 1000)
    if (!Number.isFinite(durationMs) || durationMs < 1) return 'unplayable'
    if (durationMs > maxVideoMs) return 'long'
    /* A frame from the first moments, past a black first frame. */
    video.currentTime = Math.min(1, video.duration / 3)
    if (!(await waitFor(video, 'seeked'))) return 'unplayable'
    const width = video.videoWidth
    const height = video.videoHeight
    const scale = Math.min(1, 1280 / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
    const poster = await toBlob(canvas, 0.8)
    if (!poster) return 'failed'
    return { kind: 'video', bytes: file, contentType: type, width, height, durationMs, poster }
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

/** Ready a picked, dropped or pasted file for upload, or say why it cannot be taken. */
export async function prepareMedia(file: File): Promise<PreparedMedia | MediaProblem> {
  const type = typeOf(file)
  const video = MediaVideoType.safeParse(type)
  if (video.success) return prepareVideo(file, video.data)
  if (type.startsWith('image/')) return prepareImage(file)
  return 'type'
}

async function uploadFile(owner: MediaFileOwner, bytes: Blob, contentType: MediaFileType) {
  const id = MediaFileId.parse(newId())
  await ensureBackend()
  /*
   * Outside the write queue: a long video must not hold up every edit made
   * meanwhile. The command that uses the file waits for it anyway.
   */
  await api.uploadMedia({ id, owner, contentType, bytes })
  return id
}

/** Upload a prepared file and its poster. Resolves to the source to put on the media, or `undefined`. */
export async function uploadMedia(
  /** Whose file it is: a group's pelada or championship, or a venue itself. */
  owner: MediaFileOwner,
  prepared: PreparedMedia,
): Promise<MediaSource | undefined> {
  try {
    const fileId = await uploadFile(owner, prepared.bytes, prepared.contentType)
    const { width, height } = prepared
    if (prepared.kind === 'image') return { kind: 'image', fileId, width, height }
    const posterId = await uploadFile(owner, prepared.poster, 'image/jpeg')
    return { kind: 'video', fileId, posterId, width, height, durationMs: prepared.durationMs }
  } catch (error) {
    reportFailure(error)
    return undefined
  } finally {
    await refresh(['mediaFiles']).catch(() => undefined)
  }
}

/**
 * Upload a team's or a group's cropped picture as one of the group's files.
 * Resolves to its id, to set on the team by an edit of teams or on the group
 * by `setGroupIdentity`, or `undefined` after reporting why not.
 */
export async function uploadTeamPicture(
  groupId: GroupId,
  bytes: Blob,
): Promise<MediaFileId | undefined> {
  const type = MediaImageType.safeParse(bytes.type)
  if (!type.success || bytes.size === 0) {
    reportFailure(new Error('Not a picture the editor made'))
    return undefined
  }
  try {
    return await uploadFile({ kind: 'group', groupId }, bytes, type.data)
  } catch (error) {
    reportFailure(error)
    return undefined
  } finally {
    await refresh(['mediaFiles']).catch(() => undefined)
  }
}

/** The same upload, named for where a group's own picture is chosen. */
export const uploadGroupPicture = uploadTeamPicture

/* --------------------------------- Commands -------------------------------- */

function currentMedia(mediaId: MediaId): Media | undefined {
  return collections().media.get(mediaId)
}

function currentNote(noteId: MediaNoteId): MediaNote | undefined {
  return collections().mediaNotes.get(noteId)
}

function removeMediaItem(mediaId: MediaId): Promise<boolean> {
  return send('removeMedia', { mediaId })
}

function restoreMediaItem(mediaId: MediaId): Promise<boolean> {
  return send('restoreMedia', { mediaId })
}

/** Put an uploaded file on a pelada's or championship's media. Undo takes it down. */
export async function addMedia(input: {
  context: MediaContext
  source: MediaSource
  title?: string
  description?: Markdown
  match?: MediaMatch
  players: readonly PlayerId[]
}): Promise<MediaId | undefined> {
  const mediaId = MediaId.parse(newId())
  const { players, ...rest } = input
  if (!(await send('addMedia', { ...rest, players: [...players], mediaId }))) return undefined
  remember({
    label: { id: 'change.mediaAdded' },
    undo: () => removeMediaItem(mediaId),
    redo: () => restoreMediaItem(mediaId),
  })
  return mediaId
}

type MediaFields = Pick<Media, 'title' | 'description' | 'match' | 'players'>
type MediaPatch = Omit<CommandInput<'editMedia'>, 'mediaId'>

/** A media item's fields as a patch that would set them back: `null` for what was absent. */
function patchOf(media: MediaFields, keys: readonly (keyof MediaPatch)[]): MediaPatch {
  const patch: MediaPatch = {}
  for (const key of keys) {
    if (key === 'players') patch.players = media.players
    else if (key === 'title') patch.title = media.title ?? null
    else if (key === 'description') patch.description = media.description ?? null
    else patch.match = media.match ?? null
  }
  return patch
}

/**
 * Change what is said about a media item: a live edit with no Save button.
 * Undo puts the fields back while nobody else changed them since.
 */
export async function editMedia(mediaId: MediaId, patch: MediaPatch): Promise<boolean> {
  const before = currentMedia(mediaId)
  if (!before) return false
  const keys = (Object.keys(patch) as (keyof MediaPatch)[]).filter(
    (key) => patch[key] !== undefined,
  )
  if (!(await send('editMedia', { ...patch, mediaId }))) return false
  const after = currentMedia(mediaId)
  if (!after) return true
  const undoPatch = patchOf(before, keys)
  const redoPatch = patchOf(after, keys)
  if (sameValue(undoPatch, redoPatch)) return true
  function stillIs(expected: MediaPatch) {
    const now = currentMedia(mediaId)
    return now !== undefined && sameValue(patchOf(now, keys), expected)
  }
  remember({
    label: { id: 'change.mediaEdited' },
    undo: () =>
      stillIs(redoPatch)
        ? send('editMedia', { ...undoPatch, mediaId })
        : Promise.resolve(reportStale()),
    redo: () =>
      stillIs(undoPatch)
        ? send('editMedia', { ...redoPatch, mediaId })
        : Promise.resolve(reportStale()),
  })
  return true
}

/** Take a media item down. Kept, and put back by undo. */
export async function removeMedia(mediaId: MediaId): Promise<boolean> {
  if (!(await removeMediaItem(mediaId))) return false
  remember({
    label: { id: 'change.mediaRemoved' },
    announce: true,
    undo: () => restoreMediaItem(mediaId),
    redo: () => removeMediaItem(mediaId),
  })
  return true
}

function removeNote(noteId: MediaNoteId): Promise<boolean> {
  return send('removeMediaNote', { noteId })
}

function restoreNote(noteId: MediaNoteId): Promise<boolean> {
  return send('restoreMediaNote', { noteId })
}

/** Pin a note on a media item. Undo takes it off. */
export async function addMediaNote(input: {
  mediaId: MediaId
  x: number
  y: number
  from?: VideoTime
  until?: VideoTime
  text: string
}): Promise<MediaNoteId | undefined> {
  const noteId = MediaNoteId.parse(newId())
  if (!(await send('addMediaNote', { ...input, noteId }))) return undefined
  remember({
    label: { id: 'change.noteAdded' },
    undo: () => removeNote(noteId),
    redo: () => restoreNote(noteId),
  })
  return noteId
}

type NotePatch = Omit<CommandInput<'editMediaNote'>, 'noteId'>

function notePatchOf(note: MediaNote, keys: readonly (keyof NotePatch)[]): NotePatch {
  const patch: NotePatch = {}
  for (const key of keys) {
    if (key === 'from') patch.from = note.from ?? null
    else if (key === 'until') patch.until = note.until ?? null
    else if (key === 'text') patch.text = note.text
    else patch[key] = note[key]
  }
  return patch
}

/** Move, retime or rewrite a note. Undo puts it back while nobody else changed it since. */
export async function editMediaNote(noteId: MediaNoteId, patch: NotePatch): Promise<boolean> {
  const before = currentNote(noteId)
  if (!before) return false
  const keys = (Object.keys(patch) as (keyof NotePatch)[]).filter((key) => patch[key] !== undefined)
  if (!(await send('editMediaNote', { ...patch, noteId }))) return false
  const after = currentNote(noteId)
  if (!after) return true
  const undoPatch = notePatchOf(before, keys)
  const redoPatch = notePatchOf(after, keys)
  if (sameValue(undoPatch, redoPatch)) return true
  function stillIs(expected: NotePatch) {
    const now = currentNote(noteId)
    return now !== undefined && sameValue(notePatchOf(now, keys), expected)
  }
  remember({
    label: { id: 'change.noteEdited' },
    undo: () =>
      stillIs(redoPatch)
        ? send('editMediaNote', { ...undoPatch, noteId })
        : Promise.resolve(reportStale()),
    redo: () =>
      stillIs(undoPatch)
        ? send('editMediaNote', { ...redoPatch, noteId })
        : Promise.resolve(reportStale()),
  })
  return true
}

/** Take a note off. Put back by undo. */
export async function removeMediaNote(noteId: MediaNoteId): Promise<boolean> {
  if (!(await removeNote(noteId))) return false
  remember({
    label: { id: 'change.noteRemoved' },
    announce: true,
    undo: () => restoreNote(noteId),
    redo: () => removeNote(noteId),
  })
  return true
}
