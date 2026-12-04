import { timedMinutes, type Instant, type Match } from '@repo/domain'
import { CalendarClock } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { lazySheet } from '@/components/ui/sheet'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat, type Format } from '@/lib/format'
import { localDay } from '@/lib/local-time'
import { dot } from '@/lib/punctuation'

const editor = lazySheet(() =>
  import('./match-times-sheet').then((module) => module.MatchTimesSheet),
)

/** A moment as the line says it: the time on the match's own day, else the date too. */
function at(format: Format, instant: Instant, day: string): string {
  return localDay(new Date(instant)) === day
    ? format.time(instant)
    : `${format.date(instant)} ${format.time(instant)}`
}

/**
 * When the match was meant to be and how long it really ran, in one muted
 * line, only for what is known: a pelada match with no plan and no clock
 * shows nothing. The start of a match already heads the screen.
 */
function useTimesLine(match: Match, day: Instant | undefined): string | undefined {
  const intl = useIntl()
  const format = useFormat()
  const reference = match.scheduledAt ?? match.startedAt ?? day
  const base = reference === undefined ? '' : localDay(new Date(reference))
  const parts: string[] = []
  if (match.scheduledAt !== undefined) {
    parts.push(
      match.scheduledEndAt === undefined
        ? intl.formatMessage(
            { id: 'match.times.line.plannedAt' },
            { start: at(format, match.scheduledAt, base) },
          )
        : intl.formatMessage(
            { id: 'match.times.line.planned' },
            {
              start: at(format, match.scheduledAt, base),
              end: at(format, match.scheduledEndAt, base),
            },
          ),
    )
  }
  const ran = timedMinutes(match)
  if (match.startedAt !== undefined && match.endedAt !== undefined && ran !== undefined) {
    parts.push(
      intl.formatMessage(
        { id: 'match.times.line.played' },
        {
          start: at(format, match.startedAt, base),
          end: at(format, match.endedAt, base),
          duration: format.duration(ran),
        },
      ),
    )
  }
  return parts.length === 0 ? undefined : parts.join(dot)
}

/**
 * The times of a match: a muted line when any is known, which opens the
 * dates sheet for whoever may change them, and the header's icon for when
 * nothing is known yet (`MatchTimesButton`).
 */
export function MatchTimesLine({
  match,
  day,
  editable,
  className,
}: {
  match: Match
  day: Instant | undefined
  editable: boolean
  className?: string
}) {
  const intl = useIntl()
  const line = useTimesLine(match, day)
  const [open, setOpen] = useState(false)
  if (line === undefined) return null
  if (!editable) {
    return (
      <p className={cn('text-center text-sm text-text-muted', className)} data-testid="match-times">
        {line}
      </p>
    )
  }
  return (
    <>
      <button
        type="button"
        data-testid="match-times"
        className={cn(
          'min-h-11 rounded-sm px-2 text-center text-sm text-text-muted underline decoration-dotted underline-offset-4 hover:text-text hover:decoration-solid focus-visible:outline-2 focus-visible:outline-action',
          className,
        )}
        {...editor.intent}
        onClick={() => {
          setOpen(true)
        }}
      >
        {line}
        <span className="sr-only"> {intl.formatMessage({ id: 'match.times.open' })}</span>
      </button>
      <editor.Sheet open={open} onOpenChange={setOpen} match={match} day={day} />
    </>
  )
}

/** The header's way to a match's dates, for whoever may change them. */
export function MatchTimesButton({ match, day }: { match: Match; day: Instant | undefined }) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  const label = intl.formatMessage({ id: 'match.times.open' })
  return (
    <>
      <Tooltip label={label}>
        <button
          type="button"
          data-testid="match-times-open"
          aria-label={label}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
          {...editor.intent}
          onClick={() => {
            setOpen(true)
          }}
        >
          <CalendarClock aria-hidden="true" className="size-5" />
        </button>
      </Tooltip>
      <editor.Sheet open={open} onOpenChange={setOpen} match={match} day={day} />
    </>
  )
}
