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
  type HistoryFilter,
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
  VenueMediaId,
  type CourtId,
  type VenueId,
} from '@repo/domain'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { api } from './backend'
import { newId } from './clock'
import { collections } from './collections'
import { useHistoryPages, useWholeHistory } from './named-queries'
import { useReady } from './ready'
import { reportFailure } from './errors'
import { send, sendUnreported } from './send'
import { showRemoved } from './toast-store'
import { queueBatch, uploadNow, type UploadPart } from './upload-queue'

/*
 * Photos and videos of a pelada, a championship or a venue (architecture.md
 * 24). A file is prepared on the device, uploaded through the upload queue,
 * and only then put on the media by a command, so a command never carries
 * bytes. Every change is confirmed first.
 */

/** The history filter of a pelada's or a championship's media. */
function filterOf(context: MediaContext): HistoryFilter {
  return context.kind === 'session'
    ? { session: context.sessionId }
    : { competition: context.competitionId }
}

/**
 * A pelada's or a championship's media, from the group's served history
 * (docs/design/data-loading.md, section 11): every page, since the gallery
 * counts and filters what it shows.
 */
export function useMediaOf(groupId: GroupId, context: MediaContext): Media[] {
  const { rows } = useWholeHistory('media', groupId, filterOf(context))
  return useMemo(() => shownMedia(rows), [rows])
}

/** Its newest media only, the first page: for a summary that shows a few and links to the rest. */
export function useNewestMediaOf(groupId: GroupId, context: MediaContext): Media[] {
  const { rows } = useHistoryPages('media', groupId, filterOf(context))
  return useMemo(() => shownMedia(rows), [rows])
}

export function useMediaOfMatch(groupId: GroupId, matchId: MatchId): Media[] {
  const { rows } = useWholeHistory('media', groupId, { match: matchId })
  return useMemo(() => shownMedia(rows), [rows])
}

/** Removed notes included: callers use `shownNotes`. */
export function useMediaNotes(mediaId: MediaId | undefined): MediaNote[] {
  useReady('mediaNotes')
  const { data } = useLiveQuery((q) =>
    q.from({ row: collections().mediaNotes }).where(({ row }) => eq(row.mediaId, mediaId ?? '')),
  )
  return useMemo(() => (mediaId === undefined ? [] : data), [data, mediaId])
}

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

/** Immutable: a new picture is a new id. */
export function mediaUrl(id: MediaFileId): string {
  return api.mediaUrl(id)
}

export function teamPicture(team: { avatar?: MediaFileId | undefined }): string | undefined {
  return team.avatar === undefined ? undefined : mediaUrl(team.avatar)
}

export const groupPicture = teamPicture

export function thumbnailOf(source: MediaSource): MediaFileId {
  return source.kind === 'video' ? source.posterId : source.fileId
}

export const mediaAccept = [
  ...MediaImageType.options,
  ...MediaVideoType.options,
  '.mov',
  '.mp4',
  '.webm',
  'image/heic',
].join(',')

export type MediaProblem = 'type' | 'size' | 'unplayable' | 'long' | 'failed'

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

export async function prepareMedia(file: File): Promise<PreparedMedia | MediaProblem> {
  const type = typeOf(file)
  const video = MediaVideoType.safeParse(type)
  if (video.success) return prepareVideo(file, video.data)
  if (type.startsWith('image/')) return prepareImage(file)
  return 'type'
}

/** A file of a group or a venue, its id made once: every try of it is the same file. */
function mediaPart(
  owner: MediaFileOwner,
  bytes: Blob,
  contentType: MediaFileType,
): { id: MediaFileId; part: UploadPart } {
  const id = MediaFileId.parse(newId())
  return {
    id,
    part: { declared: { kind: 'media', id, owner, contentType, size: bytes.size }, bytes },
  }
}

/** The files a prepared photo or video is sent as, and the source they make once stored. */
function partsOf(
  owner: MediaFileOwner,
  prepared: PreparedMedia,
): { parts: UploadPart[]; source: MediaSource } {
  const file = mediaPart(owner, prepared.bytes, prepared.contentType)
  const { width, height } = prepared
  if (prepared.kind === 'image') {
    return { parts: [file.part], source: { kind: 'image', fileId: file.id, width, height } }
  }
  const poster = mediaPart(owner, prepared.poster, 'image/jpeg')
  return {
    parts: [file.part, poster.part],
    source: {
      kind: 'video',
      fileId: file.id,
      posterId: poster.id,
      width,
      height,
      durationMs: prepared.durationMs,
    },
  }
}

/** A prepared file as the person picked it: its name, and a picture of it the queue lets go. */
export type PickedMedia = { name: string; preview: string; prepared: PreparedMedia }

/**
 * Queue photos and videos of a pelada or a championship (`upload-queue.ts`):
 * each is uploaded, then put on the media with what was filled in once for
 * all. It goes on with the sheet closed. Answers the batch to follow and
 * each file's media id, in order.
 */
export function publishMedia(input: {
  groupId: GroupId
  context: MediaContext
  title?: CommandInput<'addMedia'>['title']
  description?: Markdown
  match?: MediaMatch
  players: readonly PlayerId[]
  files: readonly PickedMedia[]
}): { batchId: string; mediaIds: MediaId[] } {
  const { groupId, files, players, ...rest } = input
  const owner: MediaFileOwner = { kind: 'group', groupId }
  const queued = files.map((file) => {
    const mediaId = MediaId.parse(newId())
    const { parts, source } = partsOf(owner, file.prepared)
    return {
      id: mediaId,
      name: file.name,
      preview: file.preview,
      video: file.prepared.kind === 'video',
      parts,
      finish: (commandId: string) =>
        sendUnreported(
          'addMedia',
          { ...rest, source, players: [...players], mediaId },
          { commandId },
        ),
    }
  })
  return { batchId: queueBatch(queued), mediaIds: queued.map((file) => file.id) }
}

/** The same for a venue's photos and videos, of the court being looked at, if any. */
export function publishVenueMedia(input: {
  venueId: VenueId
  courtId?: CourtId
  files: readonly PickedMedia[]
}): string {
  const { venueId, courtId, files } = input
  const owner: MediaFileOwner = { kind: 'venue', venueId }
  return queueBatch(
    files.map((file) => {
      const mediaId = VenueMediaId.parse(newId())
      const { parts, source } = partsOf(owner, file.prepared)
      return {
        id: mediaId,
        name: file.name,
        preview: file.preview,
        video: file.prepared.kind === 'video',
        parts,
        finish: (commandId: string) =>
          sendUnreported(
            'addVenueMedia',
            { venueId, ...(courtId === undefined ? {} : { courtId }), source, mediaId },
            { commandId },
          ),
      }
    }),
  )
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
  const { id, part } = mediaPart({ kind: 'group', groupId }, bytes, type.data)
  return (await uploadNow(part)) ? id : undefined
}

export const uploadGroupPicture = uploadTeamPicture

function removeMediaItem(mediaId: MediaId): Promise<boolean> {
  return send('removeMedia', { mediaId })
}

function restoreMediaItem(mediaId: MediaId): Promise<boolean> {
  return send('restoreMedia', { mediaId })
}

type MediaPatch = Omit<CommandInput<'editMedia'>, 'mediaId'>

/** A live edit with no Save button. */
export function editMedia(mediaId: MediaId, patch: MediaPatch): Promise<boolean> {
  return send('editMedia', { ...patch, mediaId })
}

/**
 * On one tap. The file is kept on the server and nothing else on screen
 * brings it back, so the toast offers to for a few seconds.
 */
export async function removeMedia(mediaId: MediaId): Promise<boolean> {
  if (!(await removeMediaItem(mediaId))) return false
  showRemoved({ id: 'removed.media' }, () => restoreMediaItem(mediaId))
  return true
}

export async function addMediaNote(input: {
  mediaId: MediaId
  x: number
  y: number
  from?: VideoTime
  until?: VideoTime
  text: string
}): Promise<MediaNoteId | undefined> {
  const noteId = MediaNoteId.parse(newId())
  return (await send('addMediaNote', { ...input, noteId })) ? noteId : undefined
}

type NotePatch = Omit<CommandInput<'editMediaNote'>, 'noteId'>

export function editMediaNote(noteId: MediaNoteId, patch: NotePatch): Promise<boolean> {
  return send('editMediaNote', { ...patch, noteId })
}

/** No toast: a few words, written again in less time than a question takes. */
export function removeMediaNote(noteId: MediaNoteId): Promise<boolean> {
  return send('removeMediaNote', { noteId })
}
