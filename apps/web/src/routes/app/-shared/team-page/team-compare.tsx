import { squadOf, type BoardTeam, type PlayerId, type TeamId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { X } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { chipClass } from '@/components/ui/chip'
import { TeamBadge } from '@/components/ui/team-badge'
import { TeamPaint } from '@/components/ui/team-paint'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/button'
import { teamPicture } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { usePeek } from '../player-peek'
import { QuickCompare } from '../lineup-editor/quick-compare'
import { CompareIcon } from '../compare-icon'
import { levelOf } from '../team-board/board-state'
import { TeamPageLink, type BoardPlace } from '../team-board/board-place'
import { type TeamPageData } from './team-page-data'
import { type TeamTab } from './team-search'
import { teamFacts } from './team-details'
import { useTeamName } from '@/lib/team-label'

/**
 * The other teams of the day, to see one beside this team. Kept in the
 * address, so the pair can be shared and Back undoes the choice.
 */
export function CompareWith({
  place,
  team,
  teams,
  compared,
  tab,
}: {
  place: BoardPlace
  team: BoardTeam
  teams: readonly BoardTeam[]
  compared: TeamId | undefined
  /** The tab open, kept across the switch. */
  tab?: TeamTab | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const others = teams.filter((row) => row.id !== team.id)
  if (others.length === 0) return null
  return (
    <nav
      aria-label={intl.formatMessage({ id: 'team.compare' })}
      className="flex shrink-0 items-center gap-1.5"
      data-testid="team-compare-with"
    >
      <span className="shrink-0 text-sm font-semibold whitespace-nowrap">
        <FormattedMessage id="team.compare" />
      </span>
      {others.map((row) => {
        const chosen = row.id === compared
        return (
          <TeamPageLink
            key={row.id}
            place={place}
            teamId={team.id}
            compareWith={chosen ? undefined : row.id}
            tab={tab}
            replace
            aria-current={chosen ? 'true' : undefined}
            data-testid={`team-compare-${row.id}`}
            className={cn(chipClass(chosen), 'shrink-0')}
          >
            <TeamBadge
              colours={row.colours}
              picture={teamPicture(row)}
              name={teamName(row)}
              size="sm"
              className="size-4 rounded-full"
            />
            {teamName(row)}
            {chosen ? (
              <>
                <X aria-hidden="true" className="size-3.5" />
                <span className="sr-only">
                  <FormattedMessage id="team.compare.stop" />
                </span>
              </>
            ) : null}
          </TeamPageLink>
        )
      })}
    </nav>
  )
}

type Row = {
  key: string
  label: MessageKey
  /** How each team reads, for the screen. */
  values: readonly [string, string]
  /** What is compared: higher leads. `null`: not known for that team. */
  scores: readonly [number | null, number | null]
}

/** Which side leads a row, if either. */
function leaderOf([a, b]: readonly [number | null, number | null]): 0 | 1 | undefined {
  if (a === null || b === null || a === b) return undefined
  return a > b ? 0 : 1
}

/**
 * Two teams' numbers side by side: their level, their strength per group of
 * attributes and how well they know each other. The better of each row is
 * marked in its team's colours, with its word for screen readers.
 */
export function TeamComparison({
  teams,
  day,
}: {
  teams: readonly [BoardTeam, BoardTeam]
  day: TeamPageData
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const facts = [teamFacts(teams[0], day), teamFacts(teams[1], day)] as const
  const levels = [levelOf(teams[0].lineup, day.squad), levelOf(teams[1].lineup, day.squad)] as const

  function percent(acquainted: number, pairs: number): number | null {
    return pairs === 0 ? null : Math.round((acquainted / pairs) * 100)
  }
  const known = [
    percent(facts[0].acquainted, facts[0].pairs),
    percent(facts[1].acquainted, facts[1].pairs),
  ] as const

  const rows: Row[] = [
    {
      key: 'average',
      label: 'board.average',
      values: [
        levels[0].average === null ? format.score(null) : format.average(levels[0].average),
        levels[1].average === null ? format.score(null) : format.average(levels[1].average),
      ],
      scores: [levels[0].average, levels[1].average],
    },
    ...facts[0].groups.map(({ group, value }, index): Row => {
      const other = facts[1].groups[index]?.value ?? null
      return {
        key: group,
        label: `attribute.group.${group}`,
        values: [format.score(value), format.score(other)],
        scores: [value, other],
      }
    }),
    {
      key: 'known',
      label: 'team.compare.known',
      values: [
        known[0] === null ? format.score(null) : format.percent(known[0]),
        known[1] === null ? format.score(null) : format.percent(known[1]),
      ],
      scores: known,
    },
    {
      key: 'players',
      label: 'team.compare.players',
      values: [format.score(facts[0].members.length), format.score(facts[1].members.length)],
      /* More people is not better: nobody leads this row. */
      scores: [null, null],
    },
  ]

  return (
    <table className="w-full max-w-3xl text-sm" data-testid="team-comparison">
      <caption className="sr-only">{intl.formatMessage({ id: 'team.compare.numbers' })}</caption>
      <thead>
        <tr className="border-b border-border">
          <th scope="col" className="py-2 text-left font-semibold">
            <span className="sr-only">
              <FormattedMessage id="team.compare.what" />
            </span>
          </th>
          {teams.map((team) => (
            <th key={team.id} scope="col" className="w-1/4 py-2 text-right font-semibold">
              <span className="inline-flex max-w-full items-center justify-end gap-1.5">
                <TeamBadge
                  colours={team.colours}
                  picture={teamPicture(team)}
                  name={teamName(team)}
                  size="sm"
                />
                <span className="truncate">{teamName(team)}</span>
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const leader = leaderOf(row.scores)
          return (
            <tr key={row.key} className="border-b border-border last:border-0">
              <th scope="row" className="py-2 text-left font-normal text-text-muted">
                <FormattedMessage id={row.label} />
              </th>
              {row.values.map((value, index) => (
                <td key={teams[index]?.id} className="py-2 text-right tabular-nums">
                  <TeamPaint colours={leader === index ? teams.at(index)?.colours : undefined}>
                    <span
                      className={cn(
                        'inline-flex min-w-12 justify-end rounded-full px-2 py-0.5',
                        leader === index &&
                          'font-bold ring-2 ring-text outline-1 outline-offset-2 outline-border painted:ring-team',
                      )}
                    >
                      {value}
                      {leader === index ? (
                        <span className="sr-only">
                          {space}
                          <FormattedMessage id="team.compare.leads" />
                        </span>
                      ) : null}
                    </span>
                  </TeamPaint>
                </td>
              ))}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/**
 * Pick two players, from this team or from both compared, and see them side by
 * side: lightly here, the main numbers with the better marked; fully in the
 * panel beside the screen, a tap away. From there each one's own view is a
 * tap on their name.
 */
export function ComparePlayers({ teams, day }: { teams: readonly BoardTeam[]; day: TeamPageData }) {
  const peek = usePeek()
  const teamName = useTeamName()
  const [chosen, setChosen] = useState<readonly PlayerId[]>([])
  const titleId = useId()
  const { sessionId } = day
  const [first, second] = chosen
  const a = first === undefined ? undefined : day.squad.byId.get(first)
  const b = second === undefined ? undefined : day.squad.byId.get(second)

  function toggle(playerId: PlayerId): void {
    setChosen(
      chosen.includes(playerId)
        ? chosen.filter((id) => id !== playerId)
        : [...chosen, playerId].slice(-2),
    )
  }

  return (
    <div className="flex flex-col gap-3" data-testid="team-compare-players">
      <p className="text-sm text-text-muted">
        <FormattedMessage
          id={teams.length > 1 ? 'team.comparePlayers.hintBoth' : 'team.comparePlayers.hint'}
        />
      </p>
      <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-2">
        <div
          className={cn(
            'grid grid-cols-1 gap-3',
            teams.length > 1 && '@xl:grid-cols-2 @4xl:grid-cols-1',
          )}
        >
          {teams.map((team) => (
            <div
              key={team.id}
              role="group"
              aria-label={teamName(team)}
              className="flex flex-col gap-2"
            >
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <TeamBadge
                  colours={team.colours}
                  picture={teamPicture(team)}
                  name={teamName(team)}
                  size="sm"
                />
                {teamName(team)}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {squadOf(team.lineup).map((playerId) => {
                  const person = day.squad.byId.get(playerId)
                  if (!person) return null
                  const on = chosen.includes(playerId)
                  return (
                    <button
                      key={playerId}
                      type="button"
                      aria-pressed={on}
                      data-testid={`compare-pick-${playerId}`}
                      className={cn(chipClass(on), 'min-h-11')}
                      onClick={() => {
                        toggle(playerId)
                      }}
                    >
                      {person.name}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        {a && b ? (
          <section
            aria-labelledby={titleId}
            className="flex flex-col gap-3 rounded-2xl border border-border p-3"
            data-testid="team-quick-compare"
          >
            <h3 id={titleId} className="text-sm font-semibold">
              <FormattedMessage id="quickCompare.title" />
            </h3>
            <QuickCompare a={a} b={b} />
            {peek === undefined ? null : (
              <Button
                variant="secondary"
                className="self-start"
                data-testid="team-compare-players-open"
                onClick={() => {
                  peek(a.id, {
                    compareWith: b.id,
                    ...(sessionId === undefined ? {} : { sessionId }),
                  })
                }}
              >
                <CompareIcon className="size-4" />
                <FormattedMessage id="quickCompare.full" />
              </Button>
            )}
          </section>
        ) : null}
      </div>
    </div>
  )
}
