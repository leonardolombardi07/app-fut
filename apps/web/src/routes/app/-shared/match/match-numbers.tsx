import {
  cardColours,
  deciderOf,
  effectiveEvents,
  isAboutTheGame,
  isScoring,
  momentKinds,
  scoringTeamOf,
  sideStart,
  type CardColour,
  type Match,
  type MatchEvent,
  type MomentKind,
  type PlayEvent,
  type TeamId,
  type TeamSheet,
} from '@repo/domain'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { TeamPaint } from '@/components/ui/team-paint'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'
import { LookIcon, type Look } from './event-look'
import { useTeamName } from '@/lib/team-label'

type Row = {
  key: string
  label: string
  look?: Look
  /** Which team a line counts for in this row, if it counts at all. */
  countsFor: (event: PlayEvent) => TeamId | undefined
  /** Shown even at nil-nil: the numbers everyone expects. */
  always: boolean
  /** Which way is better: more of it, fewer, or neither (a substitution is not a merit). */
  better: Better
}

type Better = 'more' | 'fewer' | 'neither'

/* A green card is fair play; every other colour is a sanction. */
const cardBetter: Record<CardColour, Better> = {
  yellow: 'fewer',
  red: 'fewer',
  blue: 'fewer',
  green: 'more',
  white: 'fewer',
}

const momentBetter: Record<MomentKind, Better> = {
  chance: 'more',
  save: 'more',
  woodwork: 'more',
  skill: 'more',
  highlight: 'more',
  penaltyMissed: 'fewer',
  foul: 'fewer',
  injury: 'neither',
  comment: 'neither',
  time: 'neither',
}

/** Which side was better at a row, if one was. */
function betterSide(better: Better, home: number, away: number): 'home' | 'away' | undefined {
  if (better === 'neither' || home === away) return undefined
  return (better === 'more') === home > away ? 'home' : 'away'
}

/**
 * A side's number, ringed in the shirt it wore when it was the better at the
 * row: the match's colours, else the team's, else a plain ring. Its word is
 * there for screen readers, so the colour is never the only sign.
 */
function Count({ value, side, best }: { value: number; side: TeamSheet; best: boolean }) {
  return (
    <TeamPaint colours={best ? side.colours : undefined}>
      <span
        className={cn(
          'inline-flex size-12 items-center justify-center rounded-full',
          best && 'ring-4 ring-text outline-1 outline-offset-4 outline-border painted:ring-team',
        )}
      >
        {value}
        {best ? (
          <span className="sr-only">
            {space}
            <FormattedMessage id="match.numbers.better" />
          </span>
        ) : null}
      </span>
    </TeamPaint>
  )
}

export function MatchNumbers({
  match,
  events,
  teamName,
}: {
  match: Match
  events: readonly MatchEvent[]
  /** In place of a side's name over its column, such as a link to its team. */
  teamName?: ((team: TeamSheet) => ReactNode) | undefined
}) {
  const intl = useIntl()
  const called = useTeamName()
  const home = sideStart(match, events, 'home')
  const away = sideStart(match, events, 'away')
  const play = effectiveEvents(events)
  if (!home || !away) return null

  const rows: Row[] = [
    {
      key: 'goals',
      label: intl.formatMessage({ id: 'match.numbers.goals' }),
      look: { type: 'goal', penalty: false },
      countsFor: (event) => (isScoring(event) ? scoringTeamOf(match, event) : undefined),
      always: true,
      better: 'more',
    },
    {
      key: 'assists',
      label: intl.formatMessage({ id: 'match.numbers.assists' }),
      countsFor: (event) =>
        event.type === 'goal' && event.assistId !== undefined ? event.teamId : undefined,
      always: true,
      better: 'more',
    },
    {
      key: 'ownGoals',
      label: intl.formatMessage({ id: 'match.numbers.ownGoals' }),
      look: { type: 'ownGoal' },
      /* Counted against the side whose player put it in. */
      countsFor: (event) => (event.type === 'ownGoal' ? event.teamId : undefined),
      always: false,
      better: 'fewer',
    },
    ...cardColours.map((card) => ({
      key: `card-${card}`,
      label: intl.formatMessage({ id: 'match.numbers.cards' }, { card }),
      look: { type: 'card', card } as const,
      countsFor: (event: PlayEvent) =>
        event.type === 'card' && event.card === card ? event.teamId : undefined,
      always: card === 'yellow' || card === 'red',
      better: cardBetter[card],
    })),
    {
      key: 'subs',
      label: intl.formatMessage({ id: 'match.numbers.subs' }),
      look: { type: 'substitution', way: 'both' },
      countsFor: (event) =>
        event.type === 'substitution' && event.change.kind !== 'position'
          ? event.teamId
          : undefined,
      always: true,
      better: 'neither',
    },
    ...momentKinds
      .filter((kind) => !isAboutTheGame(kind))
      .map((kind) => ({
        key: `moment-${kind}`,
        label: intl.formatMessage({ id: 'match.numbers.moments' }, { kind }),
        look: { type: 'moment', kind } as const,
        countsFor: (event: PlayEvent) =>
          event.type === 'moment' && event.kind === kind ? event.teamId : undefined,
        always: false,
        better: momentBetter[kind],
      })),
  ]

  function count(teamId: TeamId, row: Row): number {
    return play.filter((event) => row.countsFor(event) === teamId).length
  }
  const shown = rows.filter((row) => row.always || count(home.id, row) + count(away.id, row) > 0)
  /* Shoot-out kicks are never goals: their own two rows, when there were kicks. */
  const decider = deciderOf(match, events)
  const kicks = decider?.kind === 'shootout' ? decider.kicks : []
  const kickRows =
    kicks.length === 0
      ? []
      : [
          {
            key: 'kicksScored',
            label: intl.formatMessage({ id: 'result.numbers.kicksScored' }),
            home: kicks.filter((kick) => kick.side === 'home' && kick.outcome === 'scored').length,
            away: kicks.filter((kick) => kick.side === 'away' && kick.outcome === 'scored').length,
          },
          {
            key: 'kickSaves',
            label: intl.formatMessage({ id: 'result.numbers.kickSaves' }),
            /* A side's keeper saves the other side's kicks. */
            home: kicks.filter((kick) => kick.side === 'away' && kick.outcome === 'saved').length,
            away: kicks.filter((kick) => kick.side === 'home' && kick.outcome === 'saved').length,
          },
        ]

  return (
    <table className="w-full table-fixed text-center" data-testid="match-numbers">
      <thead>
        <tr>
          <th scope="col" className="truncate py-2">
            {teamName?.(home) ?? called(home)}
          </th>
          <td />
          <th scope="col" className="truncate py-2">
            {teamName?.(away) ?? called(away)}
          </th>
        </tr>
      </thead>
      <tbody>
        {shown.map((row) => {
          const ours = count(home.id, row)
          const theirs = count(away.id, row)
          const best = betterSide(row.better, ours, theirs)
          return (
            <tr key={row.key} className="border-t border-border">
              <td className="py-2 font-display text-3xl">
                <Count value={ours} side={home} best={best === 'home'} />
              </td>
              <th scope="row" className="py-2 text-sm font-normal text-text-muted">
                <span className="inline-flex items-center justify-center gap-1.5">
                  {row.look === undefined ? null : <LookIcon look={row.look} size="sm" />}
                  <span>{row.label}</span>
                </span>
              </th>
              <td className="py-2 font-display text-3xl">
                <Count value={theirs} side={away} best={best === 'away'} />
              </td>
            </tr>
          )
        })}
        {kickRows.map((row) => {
          const best = betterSide('more', row.home, row.away)
          return (
            <tr key={row.key} className="border-t border-border" data-testid={`numbers-${row.key}`}>
              <td className="py-2 font-display text-3xl">
                <Count value={row.home} side={home} best={best === 'home'} />
              </td>
              <th scope="row" className="py-2 text-sm font-normal text-text-muted">
                {row.label}
              </th>
              <td className="py-2 font-display text-3xl">
                <Count value={row.away} side={away} best={best === 'away'} />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
