import { z } from 'zod'
import { AttachmentId, GroupId, Instant, PlayerId } from './ids'

/*
 * Files people attach to what they record: a receipt, a Pix comprovante, a
 * photo of the court's bill. The bytes go through a file store of their own;
 * rows elsewhere refer to an attachment by id only.
 */

/** What can be attached: photos and PDFs. Images are shrunk by the client before upload. */
export const AttachmentType = z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
export type AttachmentType = z.infer<typeof AttachmentType>

/** The largest file accepted, in bytes. */
export const maxAttachmentBytes = 5 * 1024 * 1024

/** How many files one entry can carry. */
export const maxAttachments = 6

export const Attachment = z.object({
  id: AttachmentId,
  groupId: GroupId,
  name: z.string().trim().min(1).max(120),
  contentType: AttachmentType,
  /** In bytes. */
  size: z.number().int().positive().max(maxAttachmentBytes),
  uploadedBy: PlayerId,
  at: Instant,
})
export type Attachment = z.infer<typeof Attachment>

/** The facts the client declares when it uploads; the server adds who and when. */
export const AttachmentUpload = Attachment.pick({ groupId: true, name: true, contentType: true })
export type AttachmentUpload = z.infer<typeof AttachmentUpload>

/** Ids attached to an entry: distinct, and not too many. */
export const AttachmentList = z
  .array(AttachmentId)
  .max(maxAttachments)
  .refine((ids) => new Set(ids).size === ids.length, 'Attachments must be distinct')
