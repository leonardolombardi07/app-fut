import {
  VideoTime,
  maxNoteLength,
  noteSpan,
  type Media,
  type MediaNote,
  type MediaNoteId,
} from '@repo/domain'
import { Clock, Crosshair, Ellipsis, MapPin, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { control } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { editMediaNote, removeMediaNote } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { type Spot } from './media-stage'
import { clockOf } from './scope'

/** A note being written: where it was pinned, and from when on a video. */
export type PendingNote = { spot: Spot; from: number | undefined; until: number | undefined }

/**
 * The notes of a photo or video as a list: each one's number, when it shows
 * and what it says. Choosing one shows it on the picture and, on a video,
 * goes to its moment. Writing one starts with a tap on the picture, or here.
 */
export function NotesPanel({
  media,
  notes,
  numbers,
  ms,
  selected,
  annotating,
  pending,
  canAdd,
  editable,
  nameOf,
  onSelect,
  onSeek,
  onAnnotate,
  onPending,
  onSave,
}: {
  media: Media
  notes: readonly MediaNote[]
  numbers: ReadonlyMap<MediaNoteId, number>
  ms: number
  selected: MediaNoteId | undefined
  annotating: boolean
  pending: PendingNote | undefined
  canAdd: boolean
  editable: (note: MediaNote) => boolean
  nameOf: (id: MediaNote['author']) => string
  onSelect: (id: MediaNoteId | undefined) => void
  onSeek: (ms: number) => void
  onAnnotate: (on: boolean) => void
  onPending: (pending: PendingNote | undefined) => void
  onSave: (note: PendingNote & { text: string }) => Promise<boolean>
}) {
  const video = media.source.kind === 'video'
  const durationMs = media.source.kind === 'video' ? media.source.durationMs : 0

  return (
    <div className="flex flex-col gap-4" data-testid="media-notes">
      {canAdd ? (
        pending === undefined ? (
          <div className="flex flex-col gap-2">
            <Button
              variant={annotating ? 'primary' : 'secondary'}
              fullWidth
              onClick={() => {
                onAnnotate(!annotating)
              }}
              data-testid="media-annotate"
            >
              <MapPin aria-hidden="true" className="size-4" />
              <FormattedMessage id={annotating ? 'media.notes.annotating' : 'media.notes.add'} />
            </Button>
            {annotating ? (
              <p className="flex flex-wrap gap-x-1 text-sm text-text-muted">
                <FormattedMessage id="media.notes.tapHint" values={{ video }} />
                <button
                  type="button"
                  className="font-semibold underline underline-offset-4"
                  onClick={() => {
                    onPending({
                      spot: { x: 0.5, y: 0.5 },
                      from: video ? ms : undefined,
                      until: undefined,
                    })
                  }}
                >
                  <FormattedMessage id="media.notes.centre" />
                </button>
              </p>
            ) : null}
          </div>
        ) : (
          <Composer
            pending={pending}
            video={video}
            ms={ms}
            durationMs={durationMs}
            onChange={onPending}
            onSave={onSave}
          />
        )
      ) : null}

      {notes.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="media.notes.empty" values={{ video }} />
        </p>
      ) : (
        <ol className="flex flex-col divide-y divide-border">
          {notes.map((note) => (
            <NoteRow
              key={note.id}
              note={note}
              number={numbers.get(note.id) ?? 0}
              durationMs={durationMs}
              video={video}
              ms={ms}
              selected={note.id === selected}
              editable={editable(note)}
              author={nameOf(note.author)}
              onSelect={() => {
                onSelect(note.id === selected ? undefined : note.id)
                const span = noteSpan(note, durationMs)
                if (video && span !== null) onSeek(span.from)
              }}
            />
          ))}
        </ol>
      )}
    </div>
  )
}

/** Writing a new note: its text and, on a video, when it shows. */
function Composer({
  pending,
  video,
  ms,
  durationMs,
  onChange,
  onSave,
}: {
  pending: PendingNote
  video: boolean
  ms: number
  durationMs: number
  onChange: (pending: PendingNote | undefined) => void
  onSave: (note: PendingNote & { text: string }) => Promise<boolean>
}) {
  const intl = useIntl()
  const id = useId()
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    area.current?.focus()
  }, [])
  const trimmed = text.trim()
  const until = pending.until
  const from = pending.from

  async function save() {
    if (trimmed === '') return
    setSaving(true)
    const saved = await onSave({ ...pending, text: trimmed })
    setSaving(false)
    if (saved) setText('')
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-action p-3"
      data-testid="media-note-composer"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <label htmlFor={id} className="text-sm font-semibold">
        <FormattedMessage id="media.notes.new" />
      </label>
      <textarea
        id={id}
        ref={area}
        value={text}
        rows={2}
        maxLength={maxNoteLength}
        placeholder={intl.formatMessage({ id: 'media.notes.placeholder' })}
        onChange={(event) => {
          setText(event.target.value)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            void save()
          }
          if (event.key === 'Escape') {
            event.stopPropagation()
            onChange(undefined)
          }
        }}
        className={cn(control, 'resize-none py-2')}
        data-testid="media-note-text"
      />
      {video ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Clock aria-hidden="true" className="size-4 text-text-muted" />
          <span>
            <FormattedMessage
              id="media.notes.span"
              values={{
                from: clockOf(from ?? 0),
                until: clockOf(until ?? Math.min(durationMs, (from ?? 0) + 4000)),
              }}
            />
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              onChange({
                ...pending,
                from: ms,
                until: until !== undefined && until <= ms ? undefined : until,
              })
            }}
          >
            <FormattedMessage id="media.notes.startNow" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={ms <= (from ?? 0)}
            onClick={() => {
              onChange({ ...pending, until: ms })
            }}
          >
            <FormattedMessage id="media.notes.endNow" />
          </Button>
        </div>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            onChange(undefined)
          }}
        >
          <FormattedMessage id="common.cancel" />
        </Button>
        <Button
          type="submit"
          size="sm"
          pending={saving}
          disabled={trimmed === ''}
          data-testid="media-note-save"
        >
          <FormattedMessage id="media.notes.save" />
        </Button>
      </div>
    </form>
  )
}

function NoteRow({
  note,
  number,
  durationMs,
  video,
  ms,
  selected,
  editable,
  author,
  onSelect,
}: {
  note: MediaNote
  number: number
  durationMs: number
  video: boolean
  ms: number
  selected: boolean
  editable: boolean
  author: string
  onSelect: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(note.text)
  const span = noteSpan(note, durationMs)

  async function rewrite() {
    const next = text.trim()
    setEditing(false)
    if (next === '' || next === note.text) {
      setText(note.text)
      return
    }
    if (!(await editMediaNote(note.id, { text: next }))) setText(note.text)
  }

  return (
    <li
      className={cn('flex items-start gap-3 py-3', selected && 'rounded-xl bg-surface-muted')}
      data-testid="media-note"
    >
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-start gap-3 rounded-xl px-1 text-left focus-visible:outline-2 focus-visible:outline-action"
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-volt text-sm font-bold text-on-volt">
          {number}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {editing ? null : <span className="break-words">{note.text}</span>}
          <span className="text-xs text-text-muted">
            {video ? (
              <>
                {span === null ? (
                  <FormattedMessage id="media.notes.always" />
                ) : (
                  `${clockOf(span.from)}-${clockOf(span.until)}`
                )}
                {dot}
              </>
            ) : null}
            {author}
            {dot}
            {format.date(note.at)}
          </span>
        </span>
      </button>
      {editing ? (
        <textarea
          aria-label={intl.formatMessage({ id: 'media.notes.edit' })}
          value={text}
          rows={2}
          maxLength={maxNoteLength}
          // The row was opened for this: the caret belongs in it.
          autoFocus
          onChange={(event) => {
            setText(event.target.value)
          }}
          onBlur={() => {
            void rewrite()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              event.currentTarget.blur()
            }
            if (event.key === 'Escape') {
              event.stopPropagation()
              setText(note.text)
              setEditing(false)
            }
          }}
          className={cn(control, 'min-w-0 flex-1 resize-none py-2')}
        />
      ) : null}
      {editable && !editing ? (
        <Menu
          trigger={
            <IconButton
              label={intl.formatMessage({ id: 'media.notes.actions' }, { number })}
              className="pointer-fine:size-8"
            >
              <Ellipsis aria-hidden="true" className="size-4" />
            </IconButton>
          }
        >
          <MenuItem
            icon={<Pencil />}
            onSelect={() => {
              setText(note.text)
              setEditing(true)
            }}
          >
            <FormattedMessage id="media.notes.edit" />
          </MenuItem>
          {video ? (
            <>
              <MenuItem
                icon={<Crosshair />}
                disabled={note.until !== undefined && ms >= note.until}
                onSelect={() => {
                  void editMediaNote(note.id, { from: VideoTime.parse(Math.round(ms)) })
                }}
              >
                <FormattedMessage id="media.notes.startHere" values={{ at: clockOf(ms) }} />
              </MenuItem>
              <MenuItem
                icon={<Crosshair />}
                disabled={ms <= (note.from ?? 0)}
                onSelect={() => {
                  void editMediaNote(note.id, { until: VideoTime.parse(Math.round(ms)) })
                }}
              >
                <FormattedMessage id="media.notes.endHere" values={{ at: clockOf(ms) }} />
              </MenuItem>
              <MenuItem
                icon={<Clock />}
                disabled={span === null}
                onSelect={() => {
                  void editMediaNote(note.id, { from: null, until: null })
                }}
              >
                <FormattedMessage id="media.notes.wholeVideo" />
              </MenuItem>
            </>
          ) : null}
          <MenuItem
            icon={<Trash2 />}
            tone="danger"
            onSelect={() => {
              void removeMediaNote(note.id)
            }}
          >
            <FormattedMessage id="media.notes.remove" />
          </MenuItem>
        </Menu>
      ) : null}
    </li>
  )
}
