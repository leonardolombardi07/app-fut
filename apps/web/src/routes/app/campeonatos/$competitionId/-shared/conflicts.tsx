import {
  clashesOf,
  conflictsOf,
  gameDateProblem,
  matchEdits,
  planOf,
  slotsOf,
  type Conflict,
  type Court,
  type Match,
  type MatchId,
} from '@repo/domain'
import { AlertTriangle, CalendarClock, CalendarRange } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { ClashText } from '@/lib/competition/clash-text'
import { type Championship } from '@/lib/competition/use-championship'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, space, versus } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { useDatesText } from './dates-text'

/*
 * A game's schedule conflicts, counted the way people read them (`conflictsOf`:
 * one per other game, whatever the reasons), for games still to play: a game
 * played or under way cannot move, so its old overlaps are nobody's to fix.
 */

export type ScheduleConflicts = {
  byGame: ReadonlyMap<MatchId, readonly Conflict[]>
  /** Every conflict once: two games that run into each other are one conflict. */
  count: number
}

/**
 * Every screen counts the same way. A game over is left out: its slot is when
 * it was really played and closed (a result entered late stretches it over
 * every later game), and that is history, not a clash to fix.
 */
export function scheduleConflicts(championship: Championship): ScheduleConflicts {
  const { competition, matches } = championship
  const live = matches.filter(
    (match) =>
      match.status === 'live' || (match.status === 'scheduled' && !championship.played(match)),
  )
  const clashes = clashesOf(slotsOf(live, competition.matchMinutes), competition)
  const byGame = new Map<MatchId, readonly Conflict[]>()
  const pairs = new Set<string>()
  let own = 0
  for (const match of live) {
    if (match.status !== 'scheduled' || championship.played(match)) continue
    const outside =
      match.scheduledAt === undefined ? undefined : gameDateProblem(competition, match.scheduledAt)
    const list = conflictsOf(clashes.get(match.id) ?? [], outside)
    if (list.length === 0) continue
    byGame.set(match.id, list)
    for (const conflict of list) {
      if (conflict.kind === 'game') pairs.add([match.id, conflict.with].sort().join('/'))
      else own += 1
    }
  }
  return { byGame, count: pairs.size + own }
}

export function useScheduleConflicts(championship: Championship): ScheduleConflicts {
  return useMemo(() => scheduleConflicts(championship), [championship])
}

const chip =
  'inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-danger hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action md:min-h-9'

/**
 * A game's conflicts, under its card: a button of its own, since the card is
 * already a link to the game.
 */
export function ConflictsButton({
  count,
  home,
  away,
  onOpen,
}: {
  count: number
  /** The game's teams, to tell it from the others in one list. */
  home: string
  away: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      className={cn(chip, 'w-full rounded-b-2xl border border-t-0 border-border px-3')}
      aria-haspopup="dialog"
      data-testid="game-conflicts"
      onClick={onOpen}
    >
      <AlertTriangle aria-hidden="true" className="size-3.5" />
      <FormattedMessage id="game.clashes" values={{ count }} />
      <span className="sr-only">
        {space}
        <FormattedMessage id="conflicts.open" values={{ home, away }} />
      </span>
    </button>
  )
}

/** At the top of a list of games: every conflict at once. */
export function ConflictsSummaryButton({
  conflicts,
  onOpen,
}: {
  conflicts: ScheduleConflicts
  onOpen: () => void
}) {
  if (conflicts.count === 0) return null
  return (
    <button
      type="button"
      className={cn(chip, 'rounded-full border border-danger px-3')}
      aria-haspopup="dialog"
      data-testid="conflicts-summary"
      onClick={onOpen}
    >
      <AlertTriangle aria-hidden="true" className="size-4" />
      <FormattedMessage
        id="conflicts.summary"
        values={{ count: conflicts.count, games: conflicts.byGame.size }}
      />
      <span className="sr-only">
        {space}
        <FormattedMessage id="conflicts.summary.open" />
      </span>
    </button>
  )
}

/** One sheet per screen: `open()` for every conflict, `open(id)` for one game's. */
export function useConflictsSheet({
  championship,
  conflicts,
  courts,
  manages,
  onSchedule,
  onRound,
}: {
  championship: Championship
  conflicts: ScheduleConflicts
  courts: readonly Court[]
  manages: boolean
  onSchedule: (match: Match) => void
  /** Where the screen can give a whole round a new day. */
  onRound?: ((match: Match) => void) | undefined
}): { open: (matchId?: MatchId) => void; sheet: ReactNode } {
  /* Kept while the sheet closes, so it still has what to show. */
  const [state, setState] = useState<{ open: boolean; matchId: MatchId | undefined }>({
    open: false,
    matchId: undefined,
  })
  function close(then: () => void): void {
    setState({ ...state, open: false })
    then()
  }
  return {
    open: (matchId) => {
      setState({ open: true, matchId })
    },
    sheet: (
      <ConflictsSheet
        open={state.open}
        onOpenChange={(open) => {
          setState({ ...state, open })
        }}
        championship={championship}
        conflicts={conflicts}
        courts={courts}
        matchId={state.matchId}
        manages={manages}
        onSchedule={(match) => {
          close(() => {
            onSchedule(match)
          })
        }}
        {...(onRound === undefined
          ? {}
          : {
              onRound: (match: Match) => {
                close(() => {
                  onRound(match)
                })
              },
            })}
      />
    ),
  }
}

function ConflictsSheet({
  open,
  onOpenChange,
  championship,
  conflicts,
  courts,
  matchId,
  manages,
  onSchedule,
  onRound,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  championship: Championship
  conflicts: ScheduleConflicts
  courts: readonly Court[]
  matchId: MatchId | undefined
  manages: boolean
  onSchedule: (match: Match) => void
  onRound?: (match: Match) => void
}) {
  const intl = useIntl()
  const games = championship.matches
    .filter((match) =>
      matchId === undefined ? conflicts.byGame.has(match.id) : match.id === matchId,
    )
    .sort((a, b) => (a.scheduledAt ?? '~').localeCompare(b.scheduledAt ?? '~'))
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({
        id: matchId === undefined ? 'conflicts.title' : 'conflicts.title.game',
      })}
      {...(matchId === undefined && conflicts.count > 0
        ? {
            description: intl.formatMessage(
              { id: 'conflicts.summary' },
              { count: conflicts.count, games: conflicts.byGame.size },
            ),
          }
        : {})}
      testId="conflicts-sheet"
    >
      {games.length === 0 || conflicts.count === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="conflicts.none" />
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          {games.map((match) => (
            <GameConflicts
              key={match.id}
              championship={championship}
              match={match}
              list={conflicts.byGame.get(match.id) ?? []}
              courts={courts}
              manages={manages}
              onSchedule={onSchedule}
              {...(onRound === undefined ? {} : { onRound })}
            />
          ))}
        </div>
      )}
    </Sheet>
  )
}

function GameConflicts({
  championship,
  match,
  list,
  courts,
  manages,
  onSchedule,
  onRound,
}: {
  championship: Championship
  match: Match
  list: readonly Conflict[]
  courts: readonly Court[]
  manages: boolean
  onSchedule: (match: Match) => void
  onRound?: (match: Match) => void
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const dates = useDatesText(championship.competition).range
  const { competition, teams } = championship

  function gameName(game: Match): string {
    return `${teamNameById(teamName, teams, game.homeTeamId)} ${versus} ${teamNameById(teamName, teams, game.awayTeamId)}`
  }
  function whereAndWhen(game: Match): string {
    const court = courts.find((row) => row.id === planOf(game).courtId)?.name
    return [
      game.scheduledAt === undefined ? undefined : format.shortDay(game.scheduledAt),
      game.scheduledAt === undefined ? undefined : format.time(game.scheduledAt),
      court,
    ]
      .filter(Boolean)
      .join(dot)
  }
  /** Why a game cannot be moved by this person, if it cannot. */
  function blocked(game: Match, other: boolean): string | undefined {
    if (!manages) return intl.formatMessage({ id: 'conflicts.fix.organizers' })
    if (!matchEdits(competition, game, championship.played(game)).has('schedule')) {
      return intl.formatMessage({
        id: other ? 'conflicts.fix.otherLocked' : 'conflicts.fix.locked',
      })
    }
    return undefined
  }

  const self = (
    <Fix
      icon={<CalendarClock aria-hidden="true" className="size-4" />}
      label={intl.formatMessage({ id: 'conflicts.fix.this' })}
      blocked={blocked(match, false)}
      testId={`conflicts-fix-${match.id}`}
      onClick={() => {
        onSchedule(match)
      }}
    />
  )
  const round =
    onRound === undefined ? null : (
      <Fix
        icon={<CalendarRange aria-hidden="true" className="size-4" />}
        label={intl.formatMessage({ id: 'conflicts.fix.round' })}
        blocked={manages ? undefined : intl.formatMessage({ id: 'conflicts.fix.organizers' })}
        testId={`conflicts-round-${match.id}`}
        onClick={() => {
          onRound(match)
        }}
      />
    )

  return (
    <section className="flex flex-col gap-3" data-testid={`conflicts-game-${match.id}`}>
      <header className="flex flex-col">
        <h3 className="font-semibold">{gameName(match)}</h3>
        <p className="text-xs text-text-muted">{whereAndWhen(match)}</p>
      </header>
      <ul className="flex flex-col gap-3">
        {list.map((conflict) => {
          switch (conflict.kind) {
            case 'game': {
              const other = championship.matches.find((row) => row.id === conflict.with)
              return (
                <Item
                  key={`game-${conflict.with}`}
                  title={
                    other === undefined ? undefined : (
                      <FormattedMessage
                        id="conflicts.with"
                        values={{ game: gameName(other), when: whereAndWhen(other) }}
                      />
                    )
                  }
                  reasons={conflict.clashes.map((clash) => ({
                    key: JSON.stringify(clash),
                    node: <ClashText clash={clash} competition={competition} />,
                  }))}
                >
                  {self}
                  {other === undefined ? null : (
                    <Fix
                      icon={<CalendarClock aria-hidden="true" className="size-4" />}
                      label={intl.formatMessage(
                        { id: 'conflicts.fix.other' },
                        { game: gameName(other) },
                      )}
                      blocked={blocked(other, true)}
                      testId={`conflicts-fix-${other.id}`}
                      onClick={() => {
                        onSchedule(other)
                      }}
                    />
                  )}
                  {round}
                </Item>
              )
            }
            case 'place':
              return (
                <Item
                  key={JSON.stringify(conflict.clash)}
                  reasons={[
                    {
                      key: 'clash',
                      node: <ClashText clash={conflict.clash} competition={competition} />,
                    },
                  ]}
                >
                  {self}
                  {round}
                </Item>
              )
            case 'dates':
              return (
                <Item
                  key="dates"
                  reasons={[
                    {
                      key: 'dates',
                      node: <FormattedMessage id="conflicts.dates" values={{ range: dates }} />,
                    },
                  ]}
                >
                  {self}
                </Item>
              )
          }
        })}
      </ul>
    </section>
  )
}

function Item({
  title,
  reasons,
  children,
}: {
  title?: ReactNode
  reasons: readonly { key: string; node: ReactNode }[]
  children: ReactNode
}) {
  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-border p-3">
      {title === undefined ? null : <p className="text-sm font-semibold">{title}</p>}
      <ul className="flex flex-col gap-1 text-sm">
        {reasons.map((reason) => (
          <li key={reason.key} className="flex gap-2">
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-danger" />
            <span>{reason.node}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2">
        <p className="text-xs font-semibold text-text-muted">
          <FormattedMessage id="conflicts.fix" />
        </p>
        {children}
      </div>
    </li>
  )
}

/** A way to fix it; when it cannot be taken, the reason stays in sight under it. */
function Fix({
  icon,
  label,
  blocked,
  testId,
  onClick,
}: {
  icon: ReactNode
  label: string
  blocked: string | undefined
  testId: string
  onClick: () => void
}) {
  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="secondary"
        size="sm"
        className="justify-start gap-2 text-left"
        disabled={blocked !== undefined}
        data-testid={testId}
        onClick={onClick}
      >
        {icon}
        {label}
      </Button>
      {blocked === undefined ? null : <p className="text-xs text-text-muted">{blocked}</p>}
    </div>
  )
}
