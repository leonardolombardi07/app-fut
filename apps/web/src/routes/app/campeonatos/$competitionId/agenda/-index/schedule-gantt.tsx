import {
  Instant,
  planOf,
  type Clash,
  type CompetitionTeam,
  type Court,
  type CourtId,
  type Match,
  type MatchId,
  type TeamId,
} from '@repo/domain'
import { AlertTriangle } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { teamPicture } from '@/lib/data'
import { FieldHelp } from '@/components/ui/field'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space, versus } from '@/lib/punctuation'
import { DragGhost } from '../../../../-shared/drag/drag-ghost'
import { useDrag, type Point } from '../../../../-shared/drag/use-drag'
import { useTeamName } from '@/lib/team-label'

/*
 * A day of games as lanes, one per court, on a grid of 5-minute columns from
 * 06:00 to 24:00. The column classes are safelisted in styles.css, so a bar's
 * place is a class, never an inline style.
 */
export const firstHour = 6
const columns = 216
const step = 5
const noCourt = 'none'

/** Minutes after 06:00 on that day, for a local time. */
function minutesOf(instant: string, day: Date): number {
  return Math.round((Date.parse(instant) - day.getTime()) / 60_000) - firstHour * 60
}

export type Placement = { matchId: MatchId; courtId: CourtId | null; at: Instant }

/** Where a pointer is on the grid: a court and a time, snapped to 5 minutes. */
function placeAt(point: Point): { courtId: string; minutes: number } | undefined {
  const under = document.elementFromPoint(point.x, point.y)
  const lane = under?.closest<HTMLElement>('[data-lane]')
  if (!lane) return undefined
  const box = lane.getBoundingClientRect()
  const ratio = Math.min(1, Math.max(0, (point.x - box.left) / box.width))
  const minutes = Math.round((ratio * columns * step) / step) * step
  return { courtId: lane.dataset.lane ?? noCourt, minutes }
}

function at(day: Date, minutes: number): Instant {
  return Instant.parse(new Date(day.getTime() + (firstHour * 60 + minutes) * 60_000).toISOString())
}

function Bar({
  detail,
  home,
  away,
  clashes,
  ghost = false,
}: {
  /** Said after the names: when, where, and any clash. */
  detail?: string
  home: CompetitionTeam | undefined
  away: CompetitionTeam | undefined
  clashes: readonly Clash[]
  ghost?: boolean
}) {
  const teamName = useTeamName()
  return (
    <span
      className={cn(
        'flex h-full min-w-0 items-center gap-1 overflow-hidden rounded-lg border bg-surface px-1.5 text-xs font-semibold shadow-sm',
        clashes.length > 0 ? 'border-2 border-danger' : 'border-border',
        ghost && 'w-40 shadow-xl',
      )}
    >
      {clashes.length > 0 ? (
        <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0 text-danger" />
      ) : null}
      {home ? (
        <TeamBadge
          colours={home.colours}
          picture={teamPicture(home)}
          name={teamName(home)}
          size="sm"
          className="size-4"
        />
      ) : null}
      <span className="truncate">{teamName(home)}</span>
      <span className="text-text-muted">
        {space}
        {versus}
        {space}
      </span>
      <span className="truncate">{teamName(away)}</span>
      {detail ? <span className="sr-only">{detail}</span> : null}
    </span>
  )
}

/**
 * The day's games by court. A bar opens its game; it can be dragged to
 * another time or court, or moved with Alt and the arrow keys: 15 minutes
 * sideways, one court up or down.
 */
export function ScheduleGantt({
  day,
  games,
  courts,
  teams,
  clashes,
  minutes,
  editable,
  tray,
  onOpen,
  onPlace,
}: {
  /** Local midnight of the day shown. */
  day: Date
  games: readonly Match[]
  courts: readonly Court[]
  teams: ReadonlyMap<TeamId, CompetitionTeam>
  clashes: ReadonlyMap<MatchId, readonly Clash[]>
  minutes: number
  editable: (match: Match) => boolean
  /** Games without a date, which can be dropped onto the day. */
  tray: readonly Match[]
  onOpen: (match: Match) => void
  onPlace: (placement: Placement) => void
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const format = useFormat()
  const lanes: { id: string; name: string }[] = [
    ...courts.map((court) => ({ id: court.id, name: court.name })),
    ...(games.some((match) => planOf(match).courtId === null)
      ? [{ id: noCourt, name: intl.formatMessage({ id: 'game.court.none' }) }]
      : []),
  ]
  if (lanes.length === 0)
    lanes.push({ id: noCourt, name: intl.formatMessage({ id: 'game.court.none' }) })

  const drag = useDrag<Match, { courtId: string; minutes: number }>({
    locate: (_match, point) => placeAt(point),
    onDrop(match, drop) {
      onPlace({
        matchId: match.id,
        courtId: courts.find((court) => court.id === drop.courtId)?.id ?? null,
        at: at(day, drop.minutes),
      })
    },
  })
  const held = drag.active?.item
  const over = drag.active?.drop

  function move(match: Match, minutesBy: number, laneBy: number): void {
    if (!match.scheduledAt) return
    const index = lanes.findIndex((lane) => lane.id === (planOf(match).courtId ?? noCourt))
    const lane = lanes[Math.min(lanes.length - 1, Math.max(0, index + laneBy))]
    const start = Math.max(0, minutesOf(match.scheduledAt, day) + minutesBy)
    onPlace({
      matchId: match.id,
      courtId: courts.find((court) => court.id === lane?.id)?.id ?? null,
      at: at(day, start),
    })
  }

  const span = Math.min(72, Math.max(1, Math.ceil(minutes / step)))

  /* Open on the day's first game, not at six in the morning: once per day shown. */
  const box = useRef<HTMLDivElement>(null)
  const scrolledTo = useRef('')
  const first = Math.min(
    ...games.flatMap((match) => (match.scheduledAt ? [minutesOf(match.scheduledAt, day)] : [])),
  )
  useLayoutEffect(() => {
    const element = box.current
    const key = `${String(day.getTime())}/${String(first)}`
    if (!element || !Number.isFinite(first) || scrolledTo.current === key) return
    const lane = element.querySelector<HTMLElement>('[data-lane]')
    /* Not laid out yet: try again on the next render. */
    if (!lane || element.scrollWidth <= element.clientWidth) return
    scrolledTo.current = key
    element.scrollTo({
      left: Math.max(0, (first / (columns * step)) * lane.offsetWidth - 60),
      behavior: 'instant',
    })
  })

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div
        ref={box}
        role="region"
        aria-label={intl.formatMessage({ id: 'schedule.view.courts' })}
        tabIndex={0}
        className="scroll-thin overflow-x-auto rounded-2xl border border-border"
        data-scroll-x
        data-testid="gantt"
      >
        <div className="flex min-w-max flex-col">
          {/* Hours */}
          <div className="flex">
            <div className="w-28 shrink-0" />
            <div className="grid w-1080 grid-cols-216 border-b border-border">
              {Array.from({ length: 18 }, (_, hour) => (
                <span
                  key={hour}
                  className={cn(
                    'col-span-12 border-l border-border px-1 py-1 text-xs text-text-muted',
                    `col-start-${String(hour * 12 + 1)}`,
                  )}
                >
                  {String(firstHour + hour).padStart(2, '0')}
                  <FormattedMessage id="schedule.hour" />
                </span>
              ))}
            </div>
          </div>
          {lanes.map((lane) => (
            <div key={lane.id} className="flex border-b border-border last:border-b-0">
              <div className="sticky left-0 z-10 flex w-28 shrink-0 items-center bg-surface px-3 text-sm font-semibold">
                {lane.name}
              </div>
              <div
                data-lane={lane.id}
                className={cn(
                  'relative grid h-14 w-1080 grid-cols-216 items-stretch py-1.5',
                  over?.courtId === lane.id && 'bg-drop',
                )}
              >
                {games
                  .filter(
                    (match) => (planOf(match).courtId ?? noCourt) === lane.id && match.scheduledAt,
                  )
                  .map((match) => {
                    const start = minutesOf(match.scheduledAt ?? '', day)
                    if (start < 0 || start >= columns * step) return null
                    const own = clashes.get(match.id) ?? []
                    const home = teams.get(match.homeTeamId)
                    const away = teams.get(match.awayTeamId)
                    const label = intl.formatMessage(
                      { id: 'schedule.bar' },
                      {
                        home: teamName(home),
                        away: teamName(away),
                        time: format.time(match.scheduledAt ?? ''),
                        court: lane.name,
                        clashes: own.length,
                      },
                    )
                    const canMove = editable(match)
                    return (
                      <button
                        key={match.id}
                        type="button"
                        data-testid={`bar-${match.id}`}
                        className={cn(
                          'drag-source mx-px min-w-0 text-left',
                          `col-start-${String(Math.floor(start / step) + 1)}`,
                          `col-span-${String(span)}`,
                          canMove && 'cursor-grab',
                          held?.id === match.id && 'opacity-40',
                        )}
                        onClick={() => {
                          onOpen(match)
                        }}
                        onPointerDown={
                          canMove
                            ? (event) => {
                                drag.press(event, match)
                              }
                            : undefined
                        }
                        onKeyDown={(event) => {
                          if (!event.altKey || !canMove) return
                          const moves: Record<string, [number, number]> = {
                            ArrowLeft: [-15, 0],
                            ArrowRight: [15, 0],
                            ArrowUp: [0, -1],
                            ArrowDown: [0, 1],
                          }
                          const by = moves[event.key]
                          if (!by) return
                          event.preventDefault()
                          move(match, by[0], by[1])
                        }}
                      >
                        <Bar detail={label} home={home} away={away} clashes={own} />
                      </button>
                    )
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <section
        aria-labelledby="tray-title"
        className="flex flex-col gap-2 rounded-2xl bg-surface-muted p-3"
        data-testid="tray"
      >
        <div className="flex items-center gap-1">
          <h2 id="tray-title" className="text-sm font-semibold">
            <FormattedMessage id="schedule.tray" values={{ count: tray.length }} />
          </h2>
          <FieldHelp
            label={intl.formatMessage({ id: 'schedule.tray' }, { count: tray.length })}
            help={intl.formatMessage({ id: 'schedule.tray.hint' })}
          />
        </div>
        {tray.length === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="schedule.tray.none" />
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {tray.map((match) => (
              <li key={match.id}>
                <button
                  type="button"
                  data-testid={`tray-${match.id}`}
                  className={cn(
                    'drag-source h-10 cursor-grab',
                    held?.id === match.id && 'opacity-40',
                  )}
                  onClick={() => {
                    onOpen(match)
                  }}
                  onPointerDown={(event) => {
                    drag.press(event, match)
                  }}
                >
                  <Bar
                    home={teams.get(match.homeTeamId)}
                    away={teams.get(match.awayTeamId)}
                    clashes={[]}
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {held ? (
        <DragGhost ghostRef={drag.ghostRef}>
          <span className="block h-10">
            <Bar
              home={teams.get(held.homeTeamId)}
              away={teams.get(held.awayTeamId)}
              clashes={[]}
              ghost
            />
          </span>
        </DragGhost>
      ) : null}
    </div>
  )
}
