import { maxAttachments, type Attachment, type AttachmentId, type GroupId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { FileText, Paperclip, X } from 'lucide-react'
import { Suspense, useRef, useState } from 'react'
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

/** While the receipts come: one tile's room for each. */
function TilesSkeleton({ count }: { count: number }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="size-20 animate-pulse rounded-xl bg-surface-muted" />
      ))}
    </ul>
  )
}

export function AttachmentList({
  groupId,
  ids,
}: {
  groupId: GroupId
  ids: readonly AttachmentId[]
}) {
  /* No files, no question: the receipts are asked only for an entry that names some. */
  if (ids.length === 0) return null
  return (
    <Suspense fallback={<TilesSkeleton count={ids.length} />}>
      <EntryFiles groupId={groupId} ids={ids} />
    </Suspense>
  )
}

function EntryFiles({ groupId, ids }: { groupId: GroupId; ids: readonly AttachmentId[] }) {
  const attachments = useAttachments(groupId, ids)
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

/** Each file is uploaded as soon as it is picked, so saving the form only sends their ids. */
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
  const input = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(0)
  const [problem, setProblem] = useState<UploadProblem>()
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
        <Suspense fallback={<TilesSkeleton count={value.length} />}>
          <PickedFiles
            groupId={groupId}
            ids={value}
            onRemove={(removed) => {
              onChange(value.filter((id) => id !== removed))
            }}
          />
        </Suspense>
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

function PickedFiles({
  groupId,
  ids,
  onRemove,
}: {
  groupId: GroupId
  ids: readonly AttachmentId[]
  onRemove: (id: AttachmentId) => void
}) {
  const intl = useIntl()
  const attachments = useAttachments(groupId, ids)
  return (
    <ul className="flex flex-wrap gap-2" data-testid="attachment-picked">
      {attachments.map((attachment) => (
        <li key={attachment.id} className="relative">
          <Tile attachment={attachment} />
          <span className="absolute -top-2 -right-2">
            <IconButton
              className="border border-border bg-surface"
              label={intl.formatMessage({ id: 'ledger.files.remove' }, { name: attachment.name })}
              onClick={() => {
                onRemove(attachment.id)
              }}
            >
              <X aria-hidden="true" />
            </IconButton>
          </span>
        </li>
      ))}
    </ul>
  )
}
