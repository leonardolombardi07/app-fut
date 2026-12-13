import { useMemo } from 'react'
import {
  AttachmentId,
  AttachmentType,
  maxAttachmentBytes,
  type Attachment,
  type GroupId,
} from '@repo/domain'
import { api } from './backend'
import { newId } from './clock'
import { askAgain, useWholeHistory } from './named-queries'
import { uploadNow } from './upload-queue'
import { inOrder } from './write-queue'

/*
 * A file is uploaded first and attached by id in the command that follows, so
 * a command never carries bytes.
 */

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

/** Resolves to its id, or to why it was not taken. Images are shrunk on the device first. */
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
  /* After the commands made before it, outside the write queue: a wait for the limit holds up no edit. */
  await inOrder(() => Promise.resolve())
  const stored = await uploadNow({
    declared: {
      kind: 'file',
      id,
      groupId,
      name,
      contentType: ready.contentType,
      size: ready.bytes.size,
    },
    bytes: ready.bytes,
  })
  if (!stored) return { problem: 'failed' }
  /* The receipts' history is asked again, so the new file shows where it is picked. */
  await askAgain(['attachments']).catch(() => undefined)
  return { id }
}

export function attachmentUrl(id: AttachmentId): string {
  return api.fileUrl(id)
}

/**
 * These receipts, from the group's served history of receipts (C27.5: those
 * the reader uploaded, and those the entries and claims they read name), read
 * whole, a page after another: a group keeps few files beside its entries.
 * Call it only with ids to show, so a sheet without files asks nothing.
 */
export function useAttachments(groupId: GroupId, ids: readonly AttachmentId[]): Attachment[] {
  const { rows } = useWholeHistory('attachments', groupId, {})
  return useMemo(() => {
    const wanted = new Set<string>(ids)
    return rows.filter((row) => wanted.has(row.id))
  }, [rows, ids])
}
