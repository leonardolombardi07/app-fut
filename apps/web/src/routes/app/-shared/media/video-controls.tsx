import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuRadioGroup, MenuRadioItem } from '@/components/ui/menu'
import { cn } from '@/lib/cn'
import { clockOf } from './scope'
import { useFilled, usePlaced } from './use-placed'

/** A mark on the timeline: a note starting, or a line of play the video shows. */
export type TimeMark = { ms: number; kind: 'note' | 'line'; label: string }

export const rates = ['0.25', '0.5', '1', '1.5', '2'] as const
export type Rate = (typeof rates)[number]

/**
 * The controls of a video, the browser's own replaced so they can show where
 * its notes and lines of play are, and play slowly to see a move. The bar is
 * a slider: dragged, tapped or moved with the arrow keys.
 */
export function VideoControls({
  playing,
  ms,
  durationMs,
  muted,
  rate,
  fullscreen,
  marks,
  onToggle,
  onSeek,
  onMute,
  onRate,
  onFullscreen,
}: {
  playing: boolean
  ms: number
  durationMs: number
  muted: boolean
  rate: Rate
  fullscreen: boolean
  marks: readonly TimeMark[]
  onToggle: () => void
  onSeek: (ms: number) => void
  onMute: () => void
  onRate: (rate: Rate) => void
  onFullscreen: () => void
}) {
  const intl = useIntl()
  const bar = useRef<HTMLDivElement>(null)
  const [scrubbing, setScrubbing] = useState(false)
  const fill = useFilled<HTMLSpanElement>(durationMs === 0 ? 0 : ms / durationMs)

  function at(event: PointerEvent<HTMLDivElement>): number {
    const box = event.currentTarget.getBoundingClientRect()
    const fraction = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
    return Math.round(fraction * durationMs)
  }
  function key(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 1000 : 5000
    const next: Record<string, number> = {
      ArrowLeft: ms - step,
      ArrowRight: ms + step,
      ArrowDown: ms - step,
      ArrowUp: ms + step,
      Home: 0,
      End: durationMs,
      PageUp: ms + 10_000,
      PageDown: ms - 10_000,
    }
    const target = next[event.key]
    if (target === undefined) return
    event.preventDefault()
    event.stopPropagation()
    onSeek(Math.min(durationMs, Math.max(0, target)))
  }

  return (
    <div className="flex flex-col gap-1 px-3 pb-2 sm:px-4" data-testid="video-controls">
      <div
        ref={bar}
        role="slider"
        tabIndex={0}
        aria-label={intl.formatMessage({ id: 'media.video.seek' })}
        aria-valuemin={0}
        aria-valuemax={Math.round(durationMs / 1000)}
        aria-valuenow={Math.round(ms / 1000)}
        aria-valuetext={intl.formatMessage(
          { id: 'media.video.position' },
          { at: clockOf(ms), of: clockOf(durationMs) },
        )}
        onKeyDown={key}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          setScrubbing(true)
          onSeek(at(event))
        }}
        onPointerMove={(event) => {
          if (scrubbing) onSeek(at(event))
        }}
        onPointerUp={() => {
          setScrubbing(false)
        }}
        className="group relative flex h-8 cursor-pointer touch-none items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-stage"
      >
        <span className="relative h-1 w-full overflow-hidden rounded-full bg-stage-line transition-all group-hover:h-1.5">
          <span ref={fill} className="absolute inset-y-0 left-0 bg-volt" />
        </span>
        {marks.map((mark) => (
          <Mark
            key={`${mark.kind}-${String(mark.ms)}-${mark.label}`}
            mark={mark}
            durationMs={durationMs}
          />
        ))}
        <Thumb fraction={durationMs === 0 ? 0 : ms / durationMs} />
      </div>
      <div className="flex items-center gap-1">
        <IconButton
          tone="onStage"
          label={intl.formatMessage({ id: playing ? 'media.video.pause' : 'media.video.play' })}
          onClick={onToggle}
          data-testid="video-play"
        >
          {playing ? (
            <Pause aria-hidden="true" className="fill-current" />
          ) : (
            <Play aria-hidden="true" className="fill-current" />
          )}
        </IconButton>
        <IconButton
          tone="onStage"
          label={intl.formatMessage({ id: muted ? 'media.video.unmute' : 'media.video.mute' })}
          onClick={onMute}
        >
          {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        </IconButton>
        <p className="min-w-0 flex-1 truncate px-1 text-sm text-on-stage-muted tabular-nums">
          {intl.formatMessage(
            { id: 'media.video.position' },
            { at: clockOf(ms), of: clockOf(durationMs) },
          )}
        </p>
        <Menu
          trigger={
            <button
              type="button"
              aria-label={intl.formatMessage({ id: 'media.video.rate' }, { rate })}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-2 text-sm font-semibold text-on-stage tabular-nums hover:bg-stage-raised"
            >
              {intl.formatMessage({ id: 'media.video.rate.value' }, { rate })}
            </button>
          }
        >
          <MenuRadioGroup
            value={rate}
            onValueChange={(value) => {
              const next = rates.find((option) => option === value)
              if (next) onRate(next)
            }}
          >
            {rates.map((option) => (
              <MenuRadioItem key={option} value={option}>
                {intl.formatMessage({ id: 'media.video.rate.value' }, { rate: option })}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </Menu>
        <IconButton
          tone="onStage"
          label={intl.formatMessage({
            id: fullscreen ? 'media.video.exitFullscreen' : 'media.video.fullscreen',
          })}
          onClick={onFullscreen}
        >
          {fullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
        </IconButton>
      </div>
    </div>
  )
}

function Mark({ mark, durationMs }: { mark: TimeMark; durationMs: number }) {
  const placed = usePlaced<HTMLSpanElement>(durationMs === 0 ? 0 : mark.ms / durationMs)
  return (
    <span
      ref={placed}
      title={mark.label}
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-stage',
        mark.kind === 'note' ? 'size-2.5 bg-on-stage' : 'size-3 bg-volt',
      )}
    />
  )
}

function Thumb({ fraction }: { fraction: number }) {
  const placed = usePlaced<HTMLSpanElement>(fraction)
  return (
    <span
      ref={placed}
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-on-stage shadow transition-transform group-hover:scale-125"
    />
  )
}
