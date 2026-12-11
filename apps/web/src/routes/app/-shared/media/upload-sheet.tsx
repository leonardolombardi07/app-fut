import {
  Markdown,
  MediaTitle,
  type MatchMinute,
  maxMarkdownLength,
  type MatchEventId,
  type MatchId,
  type MediaId,
  type PlayerId,
} from '@repo/domain'
import { Camera, ImagePlus, Play, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { MarkdownEditor } from '@/components/ui/markdown-editor'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import {
  mediaAccept,
  prepareMedia,
  publishMedia,
  useUploadBatch,
  type MediaProblem,
  type PreparedMedia,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { UploadActions, UploadOverview, UploadTiles } from '../uploads/upload-tiles'
import { clockOf, taggable, type MediaScope } from './scope'
import { LinePicker, MinuteField, PeoplePicker } from './pickers'

type Item = {
  key: string
  name: string
  state:
    | { kind: 'preparing' }
    | { kind: 'ready'; prepared: PreparedMedia; preview: string }
    | { kind: 'problem'; problem: MediaProblem }
}

const noMatch = 'none'
const noLines: readonly MatchEventId[] = []

/**
 * Each file is read on the device first, so a video this browser cannot play
 * is refused before anything is sent. Publishing hands the files to the
 * upload queue: the sheet then shows each one's way, and may be closed while
 * they go on.
 */
export function UploadSheet({
  open,
  onOpenChange,
  scope,
  files,
  matchId,
  lineIds = noLines,
  onPublished,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  scope: MediaScope
  /** Dropped or pasted before the sheet opened. */
  files: readonly File[]
  matchId?: MatchId | undefined
  lineIds?: readonly MatchEventId[]
  onPublished?: (ids: MediaId[]) => void
}) {
  const intl = useIntl()
  const [items, setItems] = useState<Item[]>([])
  const [match, setMatch] = useState<string>(matchId ?? noMatch)
  const [lines, setLines] = useState<readonly string[]>(lineIds)
  const [minute, setMinute] = useState<MatchMinute>()
  const [people, setPeople] = useState<readonly PlayerId[]>([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  /* What was published: the queue's batch, and each file's media id. */
  const [batch, setBatch] = useState<{ batchId: string; mediaIds: readonly MediaId[] }>()
  const sent = useUploadBatch(batch?.batchId)
  const picker = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const sequence = useRef(0)
  const taken = useRef(new Set<readonly File[]>())

  /* Previews are object URLs: let them go with their item. */
  const previews = useRef(new Set<string>())
  useEffect(
    () => () => {
      for (const url of previews.current) URL.revokeObjectURL(url)
    },
    [],
  )

  function add(list: readonly File[]) {
    for (const file of list) {
      sequence.current += 1
      const key = String(sequence.current)
      setItems((current) => [...current, { key, name: file.name, state: { kind: 'preparing' } }])
      void prepareMedia(file).then((prepared) => {
        let state: Item['state']
        if (typeof prepared === 'string') {
          state = { kind: 'problem', problem: prepared }
        } else {
          const preview = URL.createObjectURL(
            prepared.kind === 'video' ? prepared.poster : prepared.bytes,
          )
          previews.current.add(preview)
          state = { kind: 'ready', prepared, preview }
        }
        setItems((current) => current.map((item) => (item.key === key ? { ...item, state } : item)))
      })
    }
  }

  /* Once each. */
  useEffect(() => {
    if (!open || files.length === 0 || taken.current.has(files)) return
    taken.current.add(files)
    add(files)
  }, [open, files])

  useEffect(() => {
    if (!open) return
    function paste(event: ClipboardEvent) {
      const pasted = [...(event.clipboardData?.files ?? [])]
      if (pasted.length === 0) return
      event.preventDefault()
      add(pasted)
    }
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('paste', paste)
    }
  }, [open])

  function reset() {
    for (const url of previews.current) URL.revokeObjectURL(url)
    previews.current.clear()
    setItems([])
    setLines(lineIds)
    setMinute(undefined)
    setPeople([])
    setTitle('')
    setDescription('')
    setMatch(matchId ?? noMatch)
    setBatch(undefined)
  }

  /* Once every file went or was taken out, the sheet closes on what was published. */
  const ended = batch === undefined ? undefined : sent.sent
  useEffect(() => {
    if (batch === undefined || ended === undefined) return
    const added = batch.mediaIds.filter((id) => ended.includes(id))
    onOpenChange(false)
    reset()
    if (added.length > 0) onPublished?.(added)
  }, [ended])

  const chosen = scope.matches.find((row) => row.id === match)
  const ready = items.filter((item) => item.state.kind === 'ready')
  const preparing = items.some((item) => item.state.kind === 'preparing')
  const titleValue = MediaTitle.safeParse(title)
  const descriptionValue = Markdown.safeParse(description)

  function publish() {
    const picked = items.flatMap((item) =>
      item.state.kind === 'ready'
        ? [{ name: item.name, preview: item.state.preview, prepared: item.state.prepared }]
        : [],
    )
    if (picked.length === 0) return
    /* The queue lets the previews go with its items. */
    for (const file of picked) previews.current.delete(file.preview)
    setItems([])
    const { batchId, mediaIds } = publishMedia({
      groupId: scope.groupId,
      context: scope.context,
      ...(titleValue.success ? { title: titleValue.data } : {}),
      ...(descriptionValue.success ? { description: descriptionValue.data } : {}),
      ...(chosen === undefined
        ? {}
        : {
            match: {
              matchId: chosen.id,
              ...(minute === undefined ? {} : { minute }),
              lines: chosen.lines
                .filter((line) => lines.includes(line.id))
                .map((line) => ({ eventId: line.id })),
            },
          }),
      players: people,
      files: picked,
    })
    setBatch({ batchId, mediaIds })
  }

  const pool = taggable(scope, chosen, people)

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        /* Closed while the files go: the queue keeps them, and the shell shows them. */
        onOpenChange(next)
        if (!next) reset()
      }}
      title={intl.formatMessage({
        id: batch === undefined ? 'media.upload.title' : 'uploads.title',
      })}
      help={intl.formatMessage({ id: 'media.upload.description' })}
      size="wide"
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="media-upload"
    >
      {batch === undefined ? null : <UploadTiles items={sent.items} />}
      <div
        className={cn('flex flex-col gap-5', batch !== undefined && 'hidden')}
        onDragOver={(event) => {
          event.preventDefault()
        }}
        onDrop={(event) => {
          event.preventDefault()
          add([...event.dataTransfer.files])
        }}
      >
        <input
          ref={picker}
          type="file"
          multiple
          accept={mediaAccept}
          className="sr-only"
          tabIndex={-1}
          data-testid="media-file-input"
          onChange={(event) => {
            add([...(event.target.files ?? [])])
            event.target.value = ''
          }}
        />
        <input
          ref={camera}
          type="file"
          accept="image/*,video/*"
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            add([...(event.target.files ?? [])])
            event.target.value = ''
          }}
        />

        <ul
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4"
          data-testid="media-upload-items"
        >
          {items.map((item) => (
            <PickedTile
              key={item.key}
              item={item}
              onRemove={() => {
                setItems((current) => current.filter((row) => row.key !== item.key))
              }}
            />
          ))}
          <li>
            <button
              type="button"
              onClick={() => picker.current?.click()}
              data-testid="media-pick"
              className="flex aspect-video w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border p-2 text-center text-sm font-semibold text-text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action disabled:opacity-50"
            >
              <ImagePlus aria-hidden="true" className="size-6" />
              <FormattedMessage
                id={items.length === 0 ? 'media.upload.pick' : 'media.upload.more'}
              />
            </button>
          </li>
          {/* A phone's own camera frames and focuses better than anything in a page. */}
          <li className="pointer-fine:hidden">
            <button
              type="button"
              onClick={() => camera.current?.click()}
              className="flex aspect-video w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border p-2 text-center text-sm font-semibold text-text-muted hover:bg-surface-muted disabled:opacity-50"
            >
              <Camera aria-hidden="true" className="size-6" />
              <FormattedMessage id="media.upload.camera" />
            </button>
          </li>
        </ul>
        <p className="-mt-3 text-sm text-text-muted max-md:hidden">
          <FormattedMessage id="media.upload.dropHint" />
        </p>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-5">
            <Combobox
              label={intl.formatMessage({ id: 'media.field.match' })}
              help={intl.formatMessage({ id: 'media.field.match.hint' })}
              value={match}
              onValueChange={(value) => {
                setMatch(value)
                setLines([])
              }}
              options={[
                {
                  value: noMatch,
                  label: intl.formatMessage(
                    { id: 'media.field.match.none' },
                    { context: scope.context.kind },
                  ),
                },
                ...scope.matches.map((row) => ({
                  value: row.id,
                  label: row.name,
                  detail: row.summary,
                })),
              ]}
              data-testid="media-match"
            />
            {chosen === undefined ? null : <MinuteField value={minute} onChange={setMinute} />}
            {chosen !== undefined && chosen.lines.length > 0 ? (
              <LinePicker lines={chosen.lines} chosen={lines} onChange={setLines} />
            ) : null}
            <PeoplePicker
              people={pool}
              nameOf={scope.nameOf}
              chosen={people}
              onChange={setPeople}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <TextField
              label={intl.formatMessage({ id: 'media.field.title' })}
              {...(items.length > 1
                ? { hint: intl.formatMessage({ id: 'media.field.title.all' }) }
                : {})}
              value={title}
              maxLength={80}
              onChange={(event) => {
                setTitle(event.target.value)
              }}
              data-testid="media-title"
            />
            <MarkdownEditor
              label={intl.formatMessage({ id: 'media.field.description' })}
              value={description}
              onValueChange={setDescription}
              maxLength={maxMarkdownLength}
              rows={3}
              testId="media-description"
            />
          </div>
        </div>
      </div>
      <SheetFooter>
        {batch === undefined ? (
          <Button
            fullWidth
            disabled={ready.length === 0 || preparing}
            onClick={publish}
            data-testid="media-publish"
          >
            <FormattedMessage
              id={preparing ? 'media.upload.preparing' : 'media.upload.publish'}
              values={{ count: ready.length }}
            />
          </Button>
        ) : (
          <>
            <UploadOverview items={sent.items} />
            <UploadActions
              items={sent.items}
              batchId={batch.batchId}
              onKeepGoing={() => {
                onOpenChange(false)
                reset()
              }}
            />
          </>
        )}
      </SheetFooter>
    </Sheet>
  )
}

/** A file picked and read, before it is published. */
function PickedTile({ item, onRemove }: { item: Item; onRemove: () => void }) {
  const intl = useIntl()
  const { state } = item
  const preview = state.kind === 'ready' ? state : undefined
  return (
    <li
      className={cn(
        'relative isolate flex aspect-video flex-col justify-end overflow-hidden rounded-xl border border-border bg-surface-muted',
        state.kind === 'problem' && 'border-danger',
      )}
      data-testid="media-upload-item"
    >
      {preview === undefined ? null : (
        <img
          src={preview.preview}
          alt=""
          className="absolute inset-0 -z-10 size-full object-cover"
        />
      )}
      {preview?.prepared.kind === 'video' ? (
        <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-stage/85 px-1.5 text-xs font-semibold text-on-stage tabular-nums">
          <Play aria-hidden="true" className="size-3 fill-current" />
          {clockOf(preview.prepared.durationMs)}
        </span>
      ) : null}
      {state.kind === 'preparing' ? (
        <p className="m-auto px-2 text-center text-xs text-text-muted">
          <FormattedMessage id="media.upload.reading" />
        </p>
      ) : null}
      {state.kind === 'problem' ? (
        <p className="m-auto px-2 text-center text-xs text-danger" role="alert">
          <FormattedMessage id="media.problem" values={{ problem: state.problem }} />
        </p>
      ) : null}
      <span className="sr-only">{item.name}</span>
      <IconButton
        label={intl.formatMessage({ id: 'media.upload.remove' }, { name: item.name })}
        onClick={onRemove}
        className="absolute top-1 right-1 size-8 bg-stage/70 text-on-stage hover:bg-stage"
      >
        <X aria-hidden="true" className="size-4" />
      </IconButton>
    </li>
  )
}
