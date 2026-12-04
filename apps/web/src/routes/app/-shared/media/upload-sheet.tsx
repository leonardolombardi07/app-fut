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
  addMedia,
  mediaAccept,
  prepareMedia,
  uploadMedia,
  type MediaProblem,
  type PreparedMedia,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { clockOf, type MediaScope } from './scope'
import { LinePicker, MinuteField, PeoplePicker } from './pickers'

/** One file on its way: being read, ready, refused, or being sent. */
type Item = {
  key: string
  name: string
  state:
    | { kind: 'preparing' }
    | { kind: 'ready'; prepared: PreparedMedia; preview: string }
    | { kind: 'problem'; problem: MediaProblem }
    | { kind: 'sending'; prepared: PreparedMedia; preview: string }
}

const noMatch = 'none'
const noLines: readonly MatchEventId[] = []

/**
 * Adding photos and videos: pick, drop, paste or shoot several at once, say
 * which match and lines they show and who is in them, and publish. Each file
 * is read on the device first, so a video this browser cannot play is
 * refused before anything is sent.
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
  /** Files dropped or pasted before the sheet opened. */
  files: readonly File[]
  /** The match to start from, when adding from a match. */
  matchId?: MatchId | undefined
  /** The lines of that match it shows, when adding from a line just logged. */
  lineIds?: readonly MatchEventId[]
  /** What was added, in order. */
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
  const [progress, setProgress] = useState<{ done: number; total: number }>()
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

  /* Files handed over by a drop or a paste outside, once each. */
  useEffect(() => {
    if (!open || files.length === 0 || taken.current.has(files)) return
    taken.current.add(files)
    add(files)
  }, [open, files])

  /* While open, a paste adds what was copied. */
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
    setProgress(undefined)
  }

  const chosen = scope.matches.find((row) => row.id === match)
  const ready = items.filter((item) => item.state.kind === 'ready')
  const preparing = items.some((item) => item.state.kind === 'preparing')
  const busy = progress !== undefined
  const titleValue = MediaTitle.safeParse(title)
  const descriptionValue = Markdown.safeParse(description)

  async function publish() {
    const queue = items.flatMap((item) =>
      item.state.kind === 'ready' ? [{ item, ...item.state }] : [],
    )
    if (queue.length === 0) return
    setProgress({ done: 0, total: queue.length })
    const added: MediaId[] = []
    for (const [index, entry] of queue.entries()) {
      setItems((current) =>
        current.map((item) =>
          item.key === entry.item.key
            ? {
                ...item,
                state: { kind: 'sending', prepared: entry.prepared, preview: entry.preview },
              }
            : item,
        ),
      )
      const source = await uploadMedia({ kind: 'group', groupId: scope.groupId }, entry.prepared)
      const mediaId =
        source === undefined
          ? undefined
          : await addMedia({
              context: scope.context,
              source,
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
            })
      if (mediaId === undefined) {
        /* Kept, so it can be sent again; the shell already said what went wrong. */
        setItems((current) =>
          current.map((item) =>
            item.key === entry.item.key
              ? {
                  ...item,
                  state: { kind: 'ready', prepared: entry.prepared, preview: entry.preview },
                }
              : item,
          ),
        )
        continue
      }
      added.push(mediaId)
      setItems((current) => current.filter((item) => item.key !== entry.item.key))
      setProgress({ done: index + 1, total: queue.length })
    }
    setProgress(undefined)
    if (added.length === queue.length) {
      onOpenChange(false)
      reset()
    }
    if (added.length > 0) onPublished?.(added)
  }

  const pool =
    chosen === undefined ? scope.people : chosen.players.filter((id) => scope.people.includes(id))

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (busy) return
        onOpenChange(next)
        if (!next) reset()
      }}
      title={intl.formatMessage({ id: 'media.upload.title' })}
      description={intl.formatMessage({ id: 'media.upload.description' })}
      size="wide"
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="media-upload"
    >
      <div
        className="flex flex-col gap-5"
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
            <UploadTile
              key={item.key}
              item={item}
              disabled={busy}
              onRemove={() => {
                setItems((current) => current.filter((row) => row.key !== item.key))
              }}
            />
          ))}
          <li>
            <button
              type="button"
              disabled={busy}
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
              disabled={busy}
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
                { value: noMatch, label: intl.formatMessage({ id: 'media.field.match.none' }) },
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
        <p
          role="status"
          className={cn('text-sm text-text-muted', progress === undefined && 'sr-only')}
        >
          {progress === undefined ? null : (
            <FormattedMessage
              id="media.upload.progress"
              values={{ done: progress.done + 1, total: progress.total }}
            />
          )}
        </p>
        <Button
          fullWidth
          pending={busy}
          disabled={ready.length === 0 || preparing}
          onClick={() => {
            void publish()
          }}
          data-testid="media-publish"
        >
          <FormattedMessage
            id={preparing ? 'media.upload.preparing' : 'media.upload.publish'}
            values={{ count: ready.length }}
          />
        </Button>
      </SheetFooter>
    </Sheet>
  )
}

function UploadTile({
  item,
  disabled,
  onRemove,
}: {
  item: Item
  disabled: boolean
  onRemove: () => void
}) {
  const intl = useIntl()
  const { state } = item
  const preview = state.kind === 'ready' || state.kind === 'sending' ? state : undefined
  return (
    <li
      className={cn(
        'relative isolate flex aspect-video flex-col justify-end overflow-hidden rounded-xl border border-border bg-surface-muted',
        state.kind === 'problem' && 'border-danger',
        state.kind === 'sending' && 'animate-pulse',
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
      {disabled ? null : (
        <IconButton
          label={intl.formatMessage({ id: 'media.upload.remove' }, { name: item.name })}
          onClick={onRemove}
          className="absolute top-1 right-1 size-8 bg-stage/70 text-on-stage hover:bg-stage"
        >
          <X aria-hidden="true" className="size-4" />
        </IconButton>
      )}
    </li>
  )
}
