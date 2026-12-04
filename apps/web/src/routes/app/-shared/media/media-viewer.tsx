import { Dialog } from '@base-ui/react/dialog'
import {
  VideoTime,
  mayEditMedia,
  mayEditNote,
  can,
  noteSpan,
  shownNotes,
  type Media,
  type MediaNoteId,
} from '@repo/domain'
import { ChevronLeft, ChevronRight, Eye, EyeOff, MapPin, X } from 'lucide-react'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { useOpenChangeComplete } from '@/components/ui/sheet'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import { addMediaNote, editMediaNote, useMediaNotes } from '@/lib/data'
import { cn } from '@/lib/cn'
import { HistoryControls } from '../history-controls'
import { DetailsPanel } from './details-panel'
import { useMediaTitle } from './media-card'
import { MediaStage, type Spot } from './media-stage'
import { NotesPanel, type PendingNote } from './notes-panel'
import { type MediaScope } from './scope'
import { VideoControls, type Rate, type TimeMark } from './video-controls'
import { useMediaViewer } from './viewer-search'

export type Panel = 'details' | 'notes'

/** What the viewer keeps from one item to the next, and from one opening to the next. */
export type Preferences = {
  panel: Panel
  showNotes: boolean
  annotating: boolean
  muted: boolean
  rate: Rate
}

/**
 * The photo or video open over the page, when the address names one of
 * `media`. Stepping through keeps the viewer's settings (notes shown, the
 * panel, the sound), and closing goes back to where it was opened.
 */
export function MediaViewerHost({
  media,
  scope,
  preferences,
  onPreferencesChange,
}: {
  media: readonly Media[]
  scope: MediaScope
  /* Kept by the screen: the viewer is drawn only while open, its settings outlive it. */
  preferences: Preferences
  onPreferencesChange: (change: Partial<Preferences>) => void
}) {
  const viewer = useMediaViewer()
  /* Focus lands on the picture, not on the close button with its tooltip. */
  const landing = useRef<HTMLDivElement>(null)
  const index = media.findIndex((row) => row.id === viewer.open)
  const current = media[index]
  const onOpenChangeComplete = useOpenChangeComplete()

  return (
    <Dialog.Root
      open={current !== undefined}
      onOpenChangeComplete={onOpenChangeComplete}
      onOpenChange={(open) => {
        if (!open) viewer.close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Popup
          initialFocus={landing}
          className="fixed inset-0 z-50 flex flex-col bg-stage text-on-stage outline-none lg:flex-row"
          data-testid="media-viewer"
        >
          {current === undefined ? null : (
            <Viewer
              key={current.id}
              landing={landing}
              media={current}
              position={{ index, total: media.length }}
              previous={media[index - 1]}
              next={media[index + 1]}
              scope={scope}
              start={viewer.start}
              preferences={preferences}
              onPreferences={(change) => {
                onPreferencesChange(change)
              }}
              onStep={(id) => {
                viewer.step(id)
              }}
              onClose={() => {
                viewer.close()
              }}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** Whether a key press belongs to a field, a slider or a menu rather than to the viewer. */
function typing(target: EventTarget): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.closest('[role="slider"],[role="menu"],[role="listbox"],[role="tablist"]') !== null
  )
}

function Viewer({
  media,
  position,
  previous,
  next,
  scope,
  start,
  preferences,
  onPreferences,
  onStep,
  onClose,
  landing,
}: {
  /** Where focus lands on opening: the picture's region, so arrow keys work at once. */
  landing: RefObject<HTMLDivElement | null>
  media: Media
  position: { index: number; total: number }
  previous: Media | undefined
  next: Media | undefined
  scope: MediaScope
  /** Where to start a video, in seconds. */
  start: number | undefined
  preferences: Preferences
  onPreferences: (change: Partial<Preferences>) => void
  onStep: (id: Media['id']) => void
  onClose: () => void
}) {
  const intl = useIntl()
  const titleOf = useMediaTitle(scope)
  const allNotes = useMediaNotes(media.id)
  const notes = useMemo(() => shownNotes(allNotes), [allNotes])
  const numbers = useMemo(
    () => new Map(notes.map((note, index) => [note.id, index + 1] as const)),
    [notes],
  )
  const video = useRef<HTMLVideoElement>(null)
  const main = useRef<HTMLElement>(null)
  const swipe = useRef<{ x: number; y: number }>(undefined)
  const [ms, setMs] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [selected, setSelected] = useState<MediaNoteId>()
  const [pending, setPending] = useState<PendingNote>()
  const { panel, showNotes, annotating, muted, rate } = preferences
  const durationMs = media.source.kind === 'video' ? media.source.durationMs : 0
  const canAdd = can(scope.standing, 'media.add')
  const editable = mayEditMedia(scope.standing, scope.viewerId, media)

  /* The video follows the viewer's settings, and the clock follows the video. */
  useEffect(() => {
    const element = video.current
    if (!element) return
    element.muted = muted
    element.playbackRate = Number(rate)
  }, [muted, rate])

  useEffect(() => {
    const element = video.current
    if (!element) return
    if (start !== undefined) element.currentTime = start
    let frame = 0
    let shown = -1
    function tick() {
      if (!element) return
      const now = Math.round(element.currentTime * 1000)
      /* Ten times a second is smooth for notes and the bar, and spares the panels. */
      if (element.paused || Math.abs(now - shown) >= 100) {
        shown = now
        setMs(now)
      }
      if (!element.paused) frame = requestAnimationFrame(tick)
    }
    function play() {
      setPlaying(true)
      frame = requestAnimationFrame(tick)
    }
    function pause() {
      setPlaying(false)
      cancelAnimationFrame(frame)
      tick()
    }
    element.addEventListener('play', play)
    element.addEventListener('pause', pause)
    element.addEventListener('seeked', tick)
    element.addEventListener('ended', pause)
    return () => {
      cancelAnimationFrame(frame)
      element.removeEventListener('play', play)
      element.removeEventListener('pause', pause)
      element.removeEventListener('seeked', tick)
      element.removeEventListener('ended', pause)
    }
    /* Once per item: the viewer is keyed by it, and `start` is read once. */
  }, [])

  /* Stepping replaces this view, and the focus with it: it comes back to the picture so the arrows keep working. */
  useEffect(() => {
    const element = landing.current
    const active = document.activeElement
    if (
      element &&
      (active === null ||
        active === document.body ||
        !element.closest('[role="dialog"]')?.contains(active))
    ) {
      element.focus({ preventScroll: true })
    }
  }, [landing])

  useEffect(() => {
    function change() {
      setFullscreen(document.fullscreenElement !== null)
    }
    document.addEventListener('fullscreenchange', change)
    return () => {
      document.removeEventListener('fullscreenchange', change)
    }
  }, [])

  function toggle() {
    const element = video.current
    if (!element) return
    if (element.paused) void element.play().catch(() => undefined)
    else element.pause()
  }

  function seek(to: number) {
    const element = video.current
    if (!element) return
    element.currentTime = Math.min(durationMs, Math.max(0, to)) / 1000
    setMs(Math.round(to))
  }

  function place(spot: Spot) {
    video.current?.pause()
    const from = media.source.kind === 'video' ? ms : undefined
    setPending({ spot, from, until: undefined })
    setSelected(undefined)
    onPreferences({ panel: 'notes' })
  }

  async function save(note: PendingNote & { text: string }) {
    const id = await addMediaNote({
      mediaId: media.id,
      x: note.spot.x,
      y: note.spot.y,
      text: note.text,
      ...(note.from === undefined ? {} : { from: VideoTime.parse(Math.round(note.from)) }),
      ...(note.until === undefined ? {} : { until: VideoTime.parse(Math.round(note.until)) }),
    })
    if (id === undefined) return false
    setPending(undefined)
    setSelected(id)
    return true
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (typing(event.target)) return
    const handled: Record<string, (() => void) | undefined> = {
      ArrowLeft:
        previous === undefined
          ? undefined
          : () => {
              onStep(previous.id)
            },
      ArrowRight:
        next === undefined
          ? undefined
          : () => {
              onStep(next.id)
            },
      ' ': media.source.kind === 'video' ? toggle : undefined,
      k: media.source.kind === 'video' ? toggle : undefined,
      m: () => {
        onPreferences({ muted: !muted })
      },
      n: canAdd
        ? () => {
            onPreferences({ annotating: !annotating })
          }
        : undefined,
    }
    const action = handled[event.key]
    if (action === undefined) return
    /* A button keeps its own Space and Enter. */
    if (event.key === ' ' && event.target instanceof HTMLButtonElement) return
    event.preventDefault()
    action()
  }

  function swipeStart(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'touch' || annotating) return
    swipe.current = { x: event.clientX, y: event.clientY }
  }
  function swipeEnd(event: PointerEvent<HTMLDivElement>) {
    const from = swipe.current
    swipe.current = undefined
    if (!from) return
    const dx = event.clientX - from.x
    if (Math.abs(dx) < 60 || Math.abs(event.clientY - from.y) > 50) return
    const target = dx > 0 ? previous : next
    if (target) onStep(target.id)
  }

  const marks: TimeMark[] = [
    ...notes.flatMap((note) => {
      const span = noteSpan(note, durationMs)
      return span === null ? [] : [{ ms: span.from, kind: 'note' as const, label: note.text }]
    }),
    ...(media.match?.lines ?? []).flatMap((line) => {
      const choice = scope.matches
        .find((row) => row.id === media.match?.matchId)
        ?.lines.find((row) => row.id === line.eventId)
      return line.atMs === undefined || choice === undefined
        ? []
        : [{ ms: line.atMs, kind: 'line' as const, label: choice.label }]
    }),
  ]
  const title = titleOf(media)

  return (
    <div className="contents" onKeyDown={key}>
      <section
        ref={main}
        aria-label={title}
        className="flex min-h-0 flex-col bg-stage max-lg:h-3/5 max-lg:shrink-0 lg:flex-1"
      >
        <header className="flex items-center gap-1 px-1 py-1 sm:px-2">
          <Dialog.Close
            render={
              <IconButton
                tone="onStage"
                label={intl.formatMessage({ id: 'common.close' })}
                data-testid="media-close"
              >
                <X aria-hidden="true" />
              </IconButton>
            }
          />
          <div className="min-w-0 flex-1 px-1">
            <Dialog.Title className="truncate font-semibold">{title}</Dialog.Title>
            <p className="text-xs text-on-stage-muted tabular-nums">
              <FormattedMessage
                id="media.viewer.position"
                values={{ index: position.index + 1, total: position.total }}
              />
            </p>
          </div>
          {/* The shell's undo sits under this full-screen view: it gets its own here. */}
          <HistoryControls className="**:text-on-stage **:hover:bg-stage-raised" />
          {notes.length > 0 ? (
            <IconButton
              tone="onStage"
              label={intl.formatMessage({
                id: showNotes ? 'media.notes.hide' : 'media.notes.show',
              })}
              aria-pressed={showNotes}
              onClick={() => {
                onPreferences({ showNotes: !showNotes })
              }}
              data-testid="media-notes-visible"
            >
              {showNotes ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
            </IconButton>
          ) : null}
          {canAdd ? (
            <IconButton
              tone="onStage"
              label={intl.formatMessage({
                id: annotating ? 'media.notes.stop' : 'media.notes.add',
              })}
              aria-pressed={annotating}
              className={cn(annotating && 'bg-volt text-on-volt')}
              onClick={() => {
                const on = !annotating
                onPreferences({
                  annotating: on,
                  ...(on ? { panel: 'notes', showNotes: true } : {}),
                })
                if (!on) setPending(undefined)
              }}
              data-testid="media-annotate-toggle"
            >
              <MapPin aria-hidden="true" />
            </IconButton>
          ) : null}
        </header>

        <div
          ref={landing}
          tabIndex={-1}
          className="relative min-h-0 flex-1 touch-pan-y outline-none select-none"
          onPointerDown={swipeStart}
          onPointerUp={swipeEnd}
          onPointerCancel={() => {
            swipe.current = undefined
          }}
        >
          <MediaStage
            media={media}
            notes={notes}
            numbers={numbers}
            ms={ms}
            showNotes={showNotes}
            annotating={annotating}
            selected={selected}
            pending={pending?.spot}
            editable={(note) => mayEditNote(scope.standing, scope.viewerId, note)}
            videoRef={video}
            onPlace={place}
            onSelect={setSelected}
            onMove={(id, spot) => editMediaNote(id, { x: spot.x, y: spot.y })}
            onToggle={toggle}
          />
          {annotating && pending === undefined ? (
            <p className="pointer-events-none absolute inset-x-0 top-2 mx-auto w-fit rounded-full bg-stage/85 px-3 py-1 text-sm">
              <FormattedMessage
                id="media.notes.tapHint"
                values={{ video: media.source.kind === 'video' }}
              />
            </p>
          ) : null}
          {previous === undefined ? null : (
            <IconButton
              tone="onStage"
              label={intl.formatMessage({ id: 'media.viewer.previous' })}
              onClick={() => {
                onStep(previous.id)
              }}
              className="absolute top-1/2 left-2 -translate-y-1/2 bg-stage/60 hover:bg-stage max-sm:hidden"
              data-testid="media-previous"
            >
              <ChevronLeft aria-hidden="true" />
            </IconButton>
          )}
          {next === undefined ? null : (
            <IconButton
              tone="onStage"
              label={intl.formatMessage({ id: 'media.viewer.next' })}
              onClick={() => {
                onStep(next.id)
              }}
              className="absolute top-1/2 right-2 -translate-y-1/2 bg-stage/60 hover:bg-stage max-sm:hidden"
              data-testid="media-next"
            >
              <ChevronRight aria-hidden="true" />
            </IconButton>
          )}
        </div>

        {media.source.kind === 'video' ? (
          <VideoControls
            playing={playing}
            ms={ms}
            durationMs={durationMs}
            muted={muted}
            rate={rate}
            fullscreen={fullscreen}
            marks={marks}
            onToggle={toggle}
            onSeek={seek}
            onMute={() => {
              onPreferences({ muted: !muted })
            }}
            onRate={(value) => {
              onPreferences({ rate: value })
            }}
            onFullscreen={() => {
              if (document.fullscreenElement) void document.exitFullscreen()
              else void main.current?.requestFullscreen()
            }}
          />
        ) : null}
      </section>

      <aside
        className="flex min-h-0 flex-1 flex-col bg-surface text-text lg:w-96 lg:flex-none lg:border-l lg:border-border xl:w-md"
        aria-label={intl.formatMessage({ id: 'media.viewer.about' })}
      >
        <Tabs
          label={intl.formatMessage({ id: 'media.viewer.about' })}
          value={panel}
          onValueChange={(value) => {
            onPreferences({ panel: value })
          }}
          items={[
            {
              value: 'details',
              label: intl.formatMessage({ id: 'media.viewer.details' }),
              testId: 'media-tab-details',
            },
            {
              value: 'notes',
              label: intl.formatMessage({ id: 'media.viewer.notes' }, { count: notes.length }),
              testId: 'media-tab-notes',
            },
          ]}
          className="min-h-0 flex-1 px-4"
        >
          <TabPanel value="details" className="scroll-thin min-h-0 flex-1 overflow-y-auto pb-8">
            <DetailsPanel
              media={media}
              scope={scope}
              editable={editable}
              ms={ms}
              onSeek={seek}
              onRemoved={() => {
                const target = next ?? previous
                if (target) onStep(target.id)
                else onClose()
              }}
            />
          </TabPanel>
          <TabPanel value="notes" className="scroll-thin min-h-0 flex-1 overflow-y-auto pb-8">
            <NotesPanel
              media={media}
              notes={notes}
              numbers={numbers}
              ms={ms}
              selected={selected}
              annotating={annotating}
              pending={pending}
              canAdd={canAdd}
              editable={(note) => mayEditNote(scope.standing, scope.viewerId, note)}
              nameOf={scope.nameOf}
              onSelect={setSelected}
              onSeek={seek}
              onAnnotate={(on) => {
                onPreferences({ annotating: on, ...(on ? { showNotes: true } : {}) })
                if (!on) setPending(undefined)
              }}
              onPending={setPending}
              onSave={save}
            />
          </TabPanel>
        </Tabs>
      </aside>
    </div>
  )
}
