import { inArray, useLiveQuery } from '@tanstack/react-db'
import { AttachmentId, AttachmentType, maxAttachmentBytes, type GroupId } from '@repo/domain'
import { api, ensureBackend } from './backend'
import { newId } from './clock'
import { collections, refresh } from './collections'
import { useReady } from './ready'
import { reportFailure } from './errors'
import { inOrder } from './write-queue'

/*
 * Files attached to what people record: receipts, Pix comprovantes, photos of
 * the bill. A file is uploaded first and attached by id in the command that
 * follows, so a command never carries bytes.
 */

/** What the file picker offers. */
export const attachmentAccept = AttachmentType.options.join(',')

/** Photos straight from a phone are several megabytes; this is plenty to read a receipt. */
const longestSide = 1600

async function shrink(
  file: File,
): Promise<{ bytes: Blob; contentType: AttachmentType } | undefined> {
  const type = AttachmentType.safeParse(file.type)
  if (!type.success) return undefined
  if (type.data === 'application/pdf') return { bytes: file, contentType: type.data }
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, longestSide / Math.max(bitmap.width, bitmap.height))
  if (scale === 1 && file.size <= maxAttachmentBytes / 5) {
    bitmap.close()
    return { bytes: file, contentType: type.data }
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', 0.82)
  })
  return blob ? { bytes: blob, contentType: 'image/jpeg' } : undefined
}

export type UploadProblem = 'type' | 'size' | 'failed'

/**
 * Upload one file to a group. Resolves to its id, or to why it was not taken.
 * Images are shrunk on the device first.
 */
export async function uploadAttachment(
  groupId: GroupId,
  file: File,
): Promise<{ id: AttachmentId } | { problem: UploadProblem }> {
  let ready: Awaited<ReturnType<typeof shrink>>
  try {
    ready = await shrink(file)
  } catch {
    return { problem: 'type' }
  }
  if (!ready) return { problem: 'type' }
  if (ready.bytes.size > maxAttachmentBytes) return { problem: 'size' }
  const id = AttachmentId.parse(newId())
  const name = file.name.trim().slice(-120) || id
  try {
    await inOrder(async () => {
      await ensureBackend()
      await api.upload({ id, groupId, name, contentType: ready.contentType, bytes: ready.bytes })
    })
    await refresh(['attachments'])
    return { id }
  } catch (error) {
    reportFailure(error)
    return { problem: 'failed' }
  }
}

/** Where a file is read from, for an image or a link. */
export function attachmentUrl(id: AttachmentId): string {
  return api.fileUrl(id)
}

export function useAttachments(ids: readonly AttachmentId[]) {
  useReady('attachments')
  return useLiveQuery((q) =>
    q.from({ row: collections().attachments }).where(({ row }) => inArray(row.id, [...ids])),
  ).data
}
