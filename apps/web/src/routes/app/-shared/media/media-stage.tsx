import { noteShowsAt, type Media, type MediaNote, type MediaNoteId } from '@repo/domain'
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
  type RefObject,
} from 'react'
import { useIntl } from 'react-intl'
import { mediaUrl } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useSettled } from '../use-settled'
import { useFitted, usePlaced } from './use-placed'

/** A place on the picture, 0 to 1 of its width and height. */
export type Spot = { x: number; y: number }

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/** Where a pointer is on an element, as a spot. */
function spotOf(element: HTMLElement, event: { clientX: number; clientY: number }): Spot {
  const box = element.getBoundingClientRect()
  return {
    x: clamp((event.clientX - box.left) / box.width),
    y: clamp((event.clientY - box.top) / box.height),
  }
}

/**
 * The picture, as large as fits, with its notes over it. A note sits where
 * it was pinned on the picture's own frame, so it stays on the same spot at
 * any size. While annotating, a tap on the picture pins a new note, and a
 * note is moved by dragging it or with the arrow keys once focused.
 */
export function MediaStage({
  media,
  notes,
  numbers,
  ms,
  showNotes,
  annotating,
  selected,
  pending,
  editable,
  videoRef,
  onPlace,
  onSelect,
  onMove,
  onToggle,
}: {
  media: Media
  /** Its notes still shown, in order. */
  notes: readonly MediaNote[]
  /** Each note's number, as the list shows it. */
  numbers: ReadonlyMap<MediaNoteId, number>
  /** Where the video is, in milliseconds; 0 for a photo. */
  ms: number
  showNotes: boolean
  annotating: boolean
  selected: MediaNoteId | undefined
  /** A note being written, not saved yet. */
  pending: Spot | undefined
  /** Whether a note may be moved by this person. */
  editable: (note: MediaNote) => boolean
  videoRef: Ref<HTMLVideoElement>
  onPlace: (spot: Spot) => void
  onSelect: (id: MediaNoteId | undefined) => void
  onMove: (id: MediaNoteId, spot: Spot) => Promise<boolean>
  /** A tap on a video outside annotating: play or pause. */
  onToggle: () => void
}) {
  const intl = useIntl()
  const frame = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const { source } = media
  useFitted(frame, box, source.width, source.height)
  const durationMs = source.kind === 'video' ? source.durationMs : 0
  const visible = notes.filter(
    (note) => note.id === selected || noteShowsAt(note, ms, durationMs) || source.kind === 'image',
  )

  return (
    <div ref={frame} className="absolute inset-0 flex items-center justify-center">
      <div
        ref={box}
        className={cn('relative shrink-0', annotating && 'cursor-crosshair')}
        data-testid="media-stage"
        onClick={(event) => {
          if (event.target !== event.currentTarget && !(event.target instanceof HTMLVideoElement)) {
            return
          }
          if (annotating) {
            onPlace(spotOf(event.currentTarget, event))
            return
          }
          if (selected !== undefined) onSelect(undefined)
          else if (source.kind === 'video') onToggle()
        }}
      >
        {source.kind === 'image' ? (
          <img
            src={mediaUrl(source.fileId)}
            alt={media.title ?? intl.formatMessage({ id: 'media.untitled' }, { kind: 'image' })}
            draggable={false}
            className="pointer-events-none size-full select-none"
          />
        ) : (
          <video
            ref={videoRef}
            src={mediaUrl(source.fileId)}
            poster={mediaUrl(source.posterId)}
            playsInline
            preload="metadata"
            className="size-full bg-stage"
            data-testid="media-video"
          >
            <track kind="captions" />
          </video>
        )}
        {showNotes
          ? visible.map((note) => (
              <NotePin
                key={note.id}
                note={note}
                number={numbers.get(note.id) ?? 0}
                selected={note.id === selected}
                movable={annotating && editable(note)}
                container={box}
                onSelect={() => {
                  onSelect(note.id === selected ? undefined : note.id)
                }}
                onMove={(spot) => onMove(note.id, spot)}
              />
            ))
          : null}
        {pending === undefined ? null : <PendingPin spot={pending} />}
      </div>
    </div>
  )
}

/** A note on the picture: a numbered pin and its text beside it, on the side with more room. */
function NotePin({
  note,
  number,
  selected,
  movable,
  container,
  onSelect,
  onMove,
}: {
  note: MediaNote
  number: number
  selected: boolean
  movable: boolean
  container: RefObject<HTMLDivElement | null>
  onSelect: () => void
  onMove: (spot: Spot) => Promise<boolean>
}) {
  const intl = useIntl()
  /* Where it shows while it is moved; the saved place otherwise. */
  const [moving, setMoving] = useState<Spot>()
  const spot = moving ?? { x: note.x, y: note.y }
  const placed = usePlaced<HTMLDivElement>(spot.x, spot.y)
  const dragged = useRef<{ startX: number; startY: number; moved: boolean }>(undefined)
  /* The click that ends a drag is not a choice. */
  const justDragged = useRef(false)
  function save(next: Spot) {
    void onMove(next).then((saved) => {
      if (!saved) setMoving(undefined)
    })
  }
  const settle = useSettled(save)
  /* Held where it was let go until the saved place arrives, so it never jumps back meanwhile. */
  useEffect(() => {
    setMoving(undefined)
  }, [note.x, note.y])
  const flip = spot.x > 0.6

  function down(event: PointerEvent<HTMLButtonElement>) {
    if (!movable) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragged.current = { startX: event.clientX, startY: event.clientY, moved: false }
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragged.current
    const element = container.current
    if (!drag || !element) return
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4)
      return
    drag.moved = true
    setMoving(spotOf(element, event))
  }
  function up(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragged.current
    dragged.current = undefined
    const element = container.current
    if (!drag?.moved || !element) return
    justDragged.current = true
    const next = spotOf(element, event)
    setMoving(next)
    save(next)
  }
  function key(event: KeyboardEvent<HTMLButtonElement>) {
    if (!movable) return
    const step = event.shiftKey ? 0.05 : 0.01
    const delta: Record<string, Spot> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    }
    const by = delta[event.key]
    if (!by) return
    event.preventDefault()
    event.stopPropagation()
    const next = { x: clamp(spot.x + by.x), y: clamp(spot.y + by.y) }
    setMoving(next)
    settle(next)
  }

  return (
    <div ref={placed} className="absolute z-10 size-0" data-testid="media-note-pin">
      <button
        type="button"
        aria-pressed={selected}
        aria-label={intl.formatMessage(
          { id: movable ? 'media.note.pin.movable' : 'media.note.pin' },
          { number, text: note.text },
        )}
        onClick={(event) => {
          event.stopPropagation()
          if (justDragged.current) {
            justDragged.current = false
            return
          }
          onSelect()
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onKeyDown={key}
        className={cn(
          'absolute -top-4 -left-4 flex size-8 touch-none items-center justify-center rounded-full border-2 border-on-stage bg-volt text-sm font-bold text-on-volt shadow-lg',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-stage',
          movable && 'cursor-grab active:cursor-grabbing',
          selected && 'scale-125',
        )}
      >
        {number}
      </button>
      <p
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-0 w-max max-w-48 -translate-y-1/2 rounded-lg bg-stage/90 px-2.5 py-1.5 text-sm leading-snug text-on-stage shadow-lg ring-1 ring-stage-line sm:max-w-64',
          flip ? 'right-6' : 'left-6',
          /* A phone's picture is small: only the chosen note says its text over it, the list says the rest. */
          selected ? 'ring-2 ring-volt' : 'max-sm:hidden',
        )}
      >
        {note.text}
      </p>
    </div>
  )
}

/** Where the note being written will be. */
function PendingPin({ spot }: { spot: Spot }) {
  const placed = usePlaced<HTMLSpanElement>(spot.x, spot.y)
  return (
    <span
      ref={placed}
      aria-hidden="true"
      className="absolute z-20 -mt-4 -ml-4 size-8 animate-pulse rounded-full border-2 border-dashed border-on-stage bg-volt/60 motion-reduce:animate-none"
    />
  )
}
