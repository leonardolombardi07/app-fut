import { useMemo } from 'react'
import {
  AttachmentId,
  AttachmentType,
  maxAttachmentBytes,
  receiptsMax,
  type Attachment,
  type GroupId,
  type QueryInput,
  type QueryResult,
} from '@repo/domain'
import { api } from './backend'
import { newId } from './clock'
import { learnReceipts, seenReceipts, useNamedQueries } from './named-queries'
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
  /* Known before it shows where it is picked: the files picked before it never wait on it. */
  await learnReceipts(groupId, [id])
  return { id }
}

export function attachmentUrl(id: AttachmentId): string {
  return api.fileUrl(id)
}

/** The ids a screen shows, sorted, a question per `receiptsMax`. */
function receiptInputs(
  groupId: GroupId,
  ids: readonly AttachmentId[],
): QueryInput<'receiptsOnPage'>[] {
  const sorted = [...new Set(ids)].sort()
  const inputs: QueryInput<'receiptsOnPage'>[] = []
  for (let start = 0; start < sorted.length; start += receiptsMax) {
    inputs.push({ groupId, ids: sorted.slice(start, start + receiptsMax) })
  }
  return inputs
}

/** An answer the device can give already: every file it asks was brought by an earlier one. */
function knownReceipts(groupId: GroupId) {
  return function known(
    input: QueryInput<'receiptsOnPage'>,
  ): QueryResult<'receiptsOnPage'> | undefined {
    const seen = seenReceipts(groupId)
    const receipts = input.ids.flatMap((id) => seen.get(id) ?? [])
    return receipts.length === input.ids.length ? { groupId, receipts } : undefined
  }
}

/**
 * These receipts, asked by id (`receipts`, C27.15) under the caixa's own rule
 * (C27.5): those the reader uploaded, and those the entries and claims they
 * read name; any other is left out. In the order asked. Call it only with ids
 * to show, so a sheet without files asks nothing.
 */
export function useAttachments(groupId: GroupId, ids: readonly AttachmentId[]): Attachment[] {
  const inputs = useMemo(() => receiptInputs(groupId, ids), [groupId, ids])
  const answers = useNamedQueries('receiptsOnPage', inputs, knownReceipts(groupId))
  return useMemo(() => {
    const byId = new Map<string, Attachment>()
    for (const answer of answers) for (const file of answer.receipts) byId.set(file.id, file)
    return ids.flatMap((id) => byId.get(id) ?? [])
  }, [answers, ids])
}
