import { maxAttachments, type Attachment, type AttachmentId, type GroupId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { FileText, Paperclip, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import {
  attachmentAccept,
  attachmentUrl,
  uploadAttachment,
  useAttachments,
  type UploadProblem,
} from '@/lib/data'

const problemText: Record<UploadProblem, MessageKey> = {
  type: 'ledger.files.error.type',
  size: 'ledger.files.error.size',
  failed: 'ledger.files.error.failed',
}

/** A file as a tile: the photo itself, or a document icon with its name. Opens in a new tab. */
function Tile({ attachment }: { attachment: Attachment }) {
  const intl = useIntl()
  const image = attachment.contentType !== 'application/pdf'
  return (
    <a
      href={attachmentUrl(attachment.id)}
      target="_blank"
      rel="noreferrer"
      className="flex size-20 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-border bg-surface-muted text-xs text-text-muted"
      aria-label={intl.formatMessage({ id: 'ledger.files.open' }, { name: attachment.name })}
    >
      {image ? (
        <img
          src={attachmentUrl(attachment.id)}
          alt=""
          className="size-full object-cover"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <>
          <FileText aria-hidden="true" className="size-6" />
          <span className="w-full truncate px-1 text-center">{attachment.name}</span>
        </>
      )}
    </a>
  )
}

/** The files of an entry, read-only. */
export function AttachmentList({ ids }: { ids: readonly AttachmentId[] }) {
  const attachments = useAttachments(ids)
  if (attachments.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-2" data-testid="entry-files">
      {attachments.map((attachment) => (
        <li key={attachment.id}>
          <Tile attachment={attachment} />
        </li>
      ))}
    </ul>
  )
}

/**
 * Add photos or PDFs to what is being recorded. Each file is uploaded as soon
 * as it is picked, so saving the form only sends their ids.
 */
export function AttachmentPicker({
  groupId,
  value,
  onChange,
  onBusyChange,
}: {
  groupId: GroupId
  value: readonly AttachmentId[]
  onChange: (ids: AttachmentId[]) => void
  /** Saving waits while a file is still on its way. */
  onBusyChange: (busy: boolean) => void
}) {
  const intl = useIntl()
  const input = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(0)
  const [problem, setProblem] = useState<UploadProblem>()
  const attachments = useAttachments(value)
  const full = value.length + uploading >= maxAttachments

  async function add(files: readonly File[]) {
    setProblem(undefined)
    const room = Math.max(0, maxAttachments - value.length)
    const picked = files.slice(0, room)
    setUploading(picked.length)
    onBusyChange(picked.length > 0)
    const added: AttachmentId[] = []
    for (const file of picked) {
      const result = await uploadAttachment(groupId, file)
      if ('id' in result) added.push(result.id)
      else setProblem(result.problem)
      setUploading((count) => count - 1)
    }
    onBusyChange(false)
    onChange([...value, ...added])
  }

  return (
    <div className="flex flex-col gap-2">
      {value.length === 0 ? null : (
        <ul className="flex flex-wrap gap-2" data-testid="attachment-picked">
          {attachments.map((attachment) => (
            <li key={attachment.id} className="relative">
              <Tile attachment={attachment} />
              <span className="absolute -top-2 -right-2">
                <IconButton
                  className="border border-border bg-surface"
                  label={intl.formatMessage(
                    { id: 'ledger.files.remove' },
                    { name: attachment.name },
                  )}
                  onClick={() => {
                    onChange(value.filter((id) => id !== attachment.id))
                  }}
                >
                  <X aria-hidden="true" />
                </IconButton>
              </span>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        type="file"
        accept={attachmentAccept}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="attachment-input"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          event.target.value = ''
          void add(files)
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={full || uploading > 0}
        onClick={() => input.current?.click()}
        data-testid="attachment-add"
      >
        <Paperclip aria-hidden="true" />
        {uploading > 0 ? (
          <FormattedMessage id="ledger.files.uploading" />
        ) : (
          <FormattedMessage id="ledger.files.add" />
        )}
      </Button>
      {problem === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          <FormattedMessage id={problemText[problem]} />
        </p>
      )}
      {full && uploading === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="ledger.files.max" values={{ count: maxAttachments }} />
        </p>
      ) : null}
    </div>
  )
}
