import {
  championOf,
  computeStandings,
  decidedWinner,
  deriveBracket,
  displayName,
  scoreOf,
  topScorers,
  type Competition,
  type CompetitionTeam,
  type Match,
  type MatchEvent,
  type TeamId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { KitBadge } from '@/components/ui/kit-badge'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { BracketView } from './bracket-view'
import {
  finishMatch,
  groupEventsByMatch,
  recordDecider,
  recordGoal,
  startMatch,
  undoLastEvent,
  useMatchEvents,
  useMatches,
  usePlayers,
} from '@/lib/data'
import { scoreText, versus } from '@/lib/punctuation'

/*
 * One competition: table, fixtures and scorers. Shared by the organizer's
 * screen and the public page; `manage` adds the match sheet for entering results.
 */

type Tab = 'table' | 'bracket' | 'matches' | 'scorers'
const leagueTabs: readonly Tab[] = ['table', 'matches', 'scorers']
const cupTabs: readonly Tab[] = ['bracket', 'matches', 'scorers']
const tabLabel: Record<Tab, MessageKey> = {
  table: 'competition.tab.table',
  bracket: 'competition.tab.bracket',
  matches: 'competition.tab.matches',
  scorers: 'competition.tab.scorers',
}

const statusTone: Record<Match['status'], BadgeTone> = {
  scheduled: 'neutral',
  live: 'positive',
  finished: 'neutral',
}

function MatchSheet({
  match,
  home,
  away,
  events,
  knockout,
  onClose,
}: {
  match: Match | undefined
  home: CompetitionTeam | undefined
  away: CompetitionTeam | undefined
  events: readonly MatchEvent[]
  /** A knockout match cannot end level: a draw needs a decider before it can finish. */
  knockout: boolean
  onClose: () => void
}) {
  const intl = useIntl()
  const open = match !== undefined && home !== undefined && away !== undefined
  const through = open && knockout ? decidedWinner(match, events) : undefined
  const level = open && scoreOf(match, events).home === scoreOf(match, events).away
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={intl.formatMessage({ id: 'competition.match.sheet' })}
      {...(open ? { description: [home.name, away.name].join(` ${versus} `) } : {})}
    >
      {open ? (
        <div className="flex flex-col gap-4">
          <p className="text-center font-display text-7xl leading-none" data-testid="sheet-score">
            {scoreText(scoreOf(match, events))}
          </p>
          {match.status === 'scheduled' ? (
            <Button
              fullWidth
              data-testid="sheet-start"
              onClick={() => {
                void startMatch({ matchId: match.id })
              }}
            >
              <FormattedMessage id="competition.match.start" />
            </Button>
          ) : null}
          {match.status === 'live' ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                {[home, away].map((team) => (
                  <Button
                    key={team.id}
                    variant="secondary"
                    size="court"
                    data-testid={`sheet-goal-${team.id}`}
                    onClick={() => {
                      void recordGoal({ matchId: match.id, teamId: team.id })
                    }}
                  >
                    <FormattedMessage id="competition.match.goal" values={{ team: team.name }} />
                  </Button>
                ))}
              </div>
              <Button
                variant="ghost"
                onClick={() => {
                  void undoLastEvent({ matchId: match.id })
                }}
              >
                <FormattedMessage id="competition.match.undo" />
              </Button>
              {knockout && level ? (
                <div className="flex flex-col gap-2 rounded-2xl border border-border p-3">
                  <p className="font-semibold">
                    <FormattedMessage id="competition.decider.title" />
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {[home, away].map((team) => (
                      <Button
                        key={team.id}
                        variant={through === team.id ? 'primary' : 'secondary'}
                        aria-pressed={through === team.id}
                        data-testid={`decider-${team.id}`}
                        onClick={() => {
                          void recordDecider({ matchId: match.id, teamId: team.id })
                        }}
                      >
                        {team.name}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}
              <Button
                fullWidth
                disabled={knockout && through === undefined}
                data-testid="sheet-finish"
                onClick={() => {
                  void finishMatch({ matchId: match.id })
                }}
              >
                <FormattedMessage id="competition.match.finish" />
              </Button>
            </>
          ) : null}
          {match.status === 'finished' ? (
            <p role="status" className="text-center text-text-muted">
              <FormattedMessage id="competition.match.finishedNote" />
            </p>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  )
}

export function CompetitionView({
  competition,
  manage,
}: {
  competition: Competition
  /** Show the match sheet for entering results. */
  manage: boolean
}) {
  const intl = useIntl()
  const players = usePlayers()
  const allMatches = useMatches()
  const matches = useMemo(
    () =>
      allMatches.filter(
        (match) =>
          match.context.kind === 'competition' && match.context.competitionId === competition.id,
      ),
    [allMatches, competition.id],
  )
  const matchIds = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(matchIds)
  const eventsByMatch = useMemo(() => groupEventsByMatch(events), [events])
  const teams = useMemo(
    () => new Map<TeamId, CompetitionTeam>(competition.teams.map((team) => [team.id, team])),
    [competition.teams],
  )
  const standings = useMemo(
    () => computeStandings(competition.teams, matches, eventsByMatch, competition.points),
    [competition.teams, competition.points, matches, eventsByMatch],
  )
  const scorers = useMemo(() => topScorers(events).slice(0, 10), [events])
  const rounds = useMemo(() => {
    const byRound = new Map<number, Match[]>()
    for (const match of matches) {
      if (match.context.kind !== 'competition') continue
      byRound.set(match.context.round, [...(byRound.get(match.context.round) ?? []), match])
    }
    return [...byRound].sort(([a], [b]) => a - b)
  }, [matches])

  const cup = competition.template === 'cup'
  const tabs = cup ? cupTabs : leagueTabs
  const [tab, setTab] = useState<Tab>(cup ? 'bracket' : 'table')
  const bracket = useMemo(
    () =>
      cup
        ? deriveBracket(
            competition.teams.map((team) => team.id),
            matches,
            eventsByMatch,
          )
        : [],
    [cup, competition.teams, matches, eventsByMatch],
  )
  const championId = championOf(bracket)
  const champion = championId === undefined ? undefined : teams.get(championId)
  const [openMatchId, setOpenMatchId] = useState<Match['id']>()
  const openMatch = matches.find((match) => match.id === openMatchId)

  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label={intl.formatMessage({ id: 'competition.tab' })}
        value={tab}
        onValueChange={setTab}
        options={tabs.map((value) => ({
          value,
          label: intl.formatMessage({ id: tabLabel[value] }),
        }))}
      />

      {champion ? (
        <p
          role="status"
          className="font-display text-3xl leading-none uppercase"
          data-testid="champion"
        >
          <FormattedMessage id="competition.champion" values={{ team: champion.name }} />
        </p>
      ) : null}

      {tab === 'bracket' ? (
        <BracketView
          bracket={bracket}
          teams={teams}
          eventsByMatch={eventsByMatch}
          {...(manage ? { onOpenMatch: setOpenMatchId } : {})}
        />
      ) : null}

      {tab === 'table' ? (
        <table className="w-full text-left" data-testid="standings">
          <caption className="sr-only">
            <FormattedMessage id="competition.table.caption" />
          </caption>
          <thead className="text-xs text-text-muted uppercase">
            <tr className="border-b border-border">
              <th scope="col" className="py-2 pr-2 font-semibold">
                <span className="sr-only">
                  <FormattedMessage id="competition.table.position" />
                </span>
              </th>
              <th scope="col" className="py-2 font-semibold">
                <FormattedMessage id="competition.table.team" />
              </th>
              {(['points', 'played', 'won', 'drawn', 'lost', 'goalDifference'] as const).map(
                (column) => (
                  <th key={column} scope="col" className="px-1 py-2 text-right font-semibold">
                    <abbr
                      title={intl.formatMessage({ id: `competition.table.${column}` })}
                      className="no-underline"
                    >
                      <FormattedMessage id={`competition.table.${column}Short`} />
                    </abbr>
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {standings.map((row, index) => {
              const team = teams.get(row.teamId)
              if (!team) return null
              return (
                <tr key={row.teamId} className="border-b border-border">
                  <td className="py-3 pr-2 font-display text-xl text-text-muted">{index + 1}</td>
                  <th scope="row" className="py-3 font-semibold">
                    <span className="flex items-center gap-2">
                      <KitBadge kit={team.kit} name={team.name} size="sm" />
                      <span className="truncate">{team.name}</span>
                    </span>
                  </th>
                  <td className="px-1 py-3 text-right font-display text-2xl">{row.points}</td>
                  <td className="px-1 py-3 text-right">{row.played}</td>
                  <td className="px-1 py-3 text-right">{row.won}</td>
                  <td className="px-1 py-3 text-right">{row.drawn}</td>
                  <td className="px-1 py-3 text-right">{row.lost}</td>
                  <td className="px-1 py-3 text-right">{row.goalDifference}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : null}

      {tab === 'matches'
        ? rounds.map(([round, roundMatches]) => (
            <section key={round} className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
                <FormattedMessage id="competition.round" values={{ round }} />
              </h2>
              <ul className="flex flex-col gap-2">
                {roundMatches.map((match) => {
                  const home = teams.get(match.homeTeamId)
                  const away = teams.get(match.awayTeamId)
                  if (!home || !away) return null
                  const score = scoreOf(match, eventsByMatch.get(match.id) ?? [])
                  const row = (
                    <>
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        <KitBadge kit={home.kit} name={home.name} size="sm" />
                        <span className="truncate font-semibold">{home.name}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-center">
                        <span className="font-display text-3xl leading-none">
                          {match.status === 'scheduled' ? versus : scoreText(score)}
                        </span>
                        <Badge tone={statusTone[match.status]} className="mt-1">
                          <FormattedMessage id={`competition.match.${match.status}`} />
                        </Badge>
                      </span>
                      <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
                        <span className="truncate font-semibold">{away.name}</span>
                        <KitBadge kit={away.kit} name={away.name} size="sm" />
                      </span>
                    </>
                  )
                  return (
                    <li key={match.id}>
                      {manage ? (
                        <button
                          type="button"
                          data-testid={`match-${match.id}`}
                          onClick={() => {
                            setOpenMatchId(match.id)
                          }}
                          className="flex min-h-16 w-full items-center gap-2 rounded-2xl border border-border p-3 text-left"
                        >
                          <span className="sr-only">
                            <FormattedMessage id="competition.match.sheet" />
                          </span>
                          {row}
                        </button>
                      ) : (
                        <div className="flex min-h-16 items-center gap-2 rounded-2xl border border-border p-3">
                          {row}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))
        : null}

      {tab === 'scorers' ? (
        scorers.length === 0 ? (
          <p className="text-text-muted">
            <FormattedMessage id="competition.scorers.empty" />
          </p>
        ) : (
          <ol className="divide-y divide-border" data-testid="scorers">
            {scorers.map((row, index) => {
              const player = players.get(row.playerId)
              if (!player) return null
              return (
                <li key={row.playerId} className="flex min-h-12 items-center gap-3 py-2">
                  <span className="w-6 text-center font-display text-xl text-text-muted">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold">
                    {displayName(player)}
                  </span>
                  <span>
                    <FormattedMessage
                      id="competition.scorers.goals"
                      values={{ count: row.goals }}
                    />
                  </span>
                </li>
              )
            })}
          </ol>
        )
      ) : null}

      {manage ? (
        <MatchSheet
          match={openMatch}
          home={openMatch ? teams.get(openMatch.homeTeamId) : undefined}
          away={openMatch ? teams.get(openMatch.awayTeamId) : undefined}
          events={openMatch ? (eventsByMatch.get(openMatch.id) ?? []) : []}
          knockout={cup}
          onClose={() => {
            setOpenMatchId(undefined)
          }}
        />
      ) : null}
    </div>
  )
}
