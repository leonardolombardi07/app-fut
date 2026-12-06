import {
  abandonmentOf,
  championshipNumbers,
  noticesFor,
  planOf,
  teamRoster,
  isTableStage,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, createFileRoute } from '@tanstack/react-router'
import { AlertTriangle, CalendarClock, ChevronRight, Trophy } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { StageCard } from '@/components/ui/card'
import {
  markNoticesSeen,
  useCompetitionLog,
  useMediaOf,
  useNoticesSeen,
  useNow,
  useViewer,
} from '@/lib/data'
import { FixtureRow } from '@/lib/competition/fixture-row'
import { settledTies } from '@/lib/competition/tie-of'
import { StandingsTable } from '@/lib/competition/standings-table'
import { type Championship } from '@/lib/competition/use-championship'
import { useZonesFor } from '@/lib/competition/zones'
import { MediaHighlights } from '../../-shared/media/media-highlights'
import { type MediaScope } from '../../-shared/media/scope'
import { Section } from '../../-shared/screen'
import { attentionOf, type Attention } from './-shared/attention'
import { ChampionshipScreen } from './-shared/championship-screen'
import { GameMenu, useGameSheets } from './-shared/game-menu'
import { useCourts } from './-shared/championship-hub'
import { ScorerList } from './-shared/scorer-list'
import { NumbersCard } from './-index/numbers-card'
import { TeamMark } from './-shared/team-mark'
import { TeamLink } from './-shared/team-link'
import { SetupSteps, settingUp } from './-index/setup-steps'
import { LogLine, useDescribeEntry } from './-shared/log-entry'
import { useChampionshipMediaScope } from './-shared/media-scope'
import { pageHead } from '@/lib/head'
import { teamNameById, useTeamName } from '@/lib/team-label'

export const Route = createFileRoute('/app/campeonatos/$competitionId/')({
  head: () => pageHead({ title: 'meta.competition.overview.title' }),
  component: OverviewScreen,
})

function OverviewScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="overview">
      {(championship, manages) => <Overview championship={championship} manages={manages} />}
    </ChampionshipScreen>
  )
}

const attentionText: Record<Attention['kind'], MessageKey> = {
  overdue: 'attention.overdue',
  tie: 'attention.tie',
  decider: 'attention.decider',
  clashes: 'attention.clashes',
  postponed: 'attention.postponed',
  noDate: 'attention.noDate',
  abandoned: 'attention.abandoned',
  suspended: 'attention.suspended',
  shortRosters: 'attention.shortRosters',
}

/** Where an attention item is dealt with. */
function attentionArea(kind: Attention['kind']) {
  switch (kind) {
    case 'tie':
      return '/app/campeonatos/$competitionId/tabela' as const
    /* Games to schedule are scheduled where the calendar is (C14.14). */
    case 'clashes':
    case 'postponed':
    case 'noDate':
      return '/app/campeonatos/$competitionId/agenda' as const
    case 'suspended':
      return '/app/campeonatos/$competitionId/disciplina' as const
    case 'shortRosters':
      return '/app/campeonatos/$competitionId/times' as const
    case 'overdue':
    case 'decider':
    case 'abandoned':
      return '/app/campeonatos/$competitionId/jogos' as const
  }
}

function Overview({ championship, manages }: { championship: Championship; manages: boolean }) {
  const intl = useIntl()
  const teamName = useTeamName()
  const at = useNow()
  const courts = useCourts(championship.competition)
  const gameSheets = useGameSheets(championship)
  const { competition, matches, view, teams } = championship
  const settled = settledTies(view)
  const zonesFor = useZonesFor(competition)
  const attention = manages ? attentionOf(championship, Date.parse(at)) : []
  const champion = view.champion ? teams.get(view.champion) : undefined
  const upcoming = matches
    .filter((match) => match.status !== 'discarded' && !championship.played(match))
    .sort((a, b) => (a.scheduledAt ?? '~').localeCompare(b.scheduledAt ?? '~'))
    .slice(0, 4)
  const latest = matches
    .filter((match) => match.status !== 'discarded' && championship.played(match))
    .sort((a, b) =>
      (b.endedAt ?? b.scheduledAt ?? '').localeCompare(a.endedAt ?? a.scheduledAt ?? ''),
    )
    .slice(0, 4)
  const table = view.stages.find((state) => state.tables.length === 1 && state.entrants)
  const numbers = useMemo(
    () =>
      championshipNumbers({
        teamIds: competition.teams.map((team) => team.id),
        matches,
        events: championship.events,
        outcomes: view.outcomes,
      }),
    [competition.teams, matches, championship.events, view.outcomes],
  )
  const topScorers = championship.scorers.slice(0, 5)
  function courtName(match: (typeof matches)[number]): string | undefined {
    return courts.find((court) => court.id === planOf(match).courtId)?.name
  }

  function row(match: (typeof matches)[number]) {
    return (
      <li key={match.id} className="min-w-0">
        <FixtureRow
          match={match}
          home={teams.get(match.homeTeamId)}
          away={teams.get(match.awayTeamId)}
          outcome={view.outcomes.get(match.id)}
          abandoned={abandonmentOf(championship.events.get(match.id) ?? [])}
          events={championship.events.get(match.id) ?? []}
          tie={settled.get(match.id)}
          courtName={courtName(match)}
          page={{ competitionId: competition.id }}
          menu={
            manages ? (
              <GameMenu
                championship={championship}
                match={match}
                home={teamNameById(teamName, teams, match.homeTeamId)}
                away={teamNameById(teamName, teams, match.awayTeamId)}
                onSchedule={() => {
                  gameSheets.schedule(match)
                }}
                onEdit={() => {
                  gameSheets.edit(match)
                }}
              />
            ) : undefined
          }
        />
      </li>
    )
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 @5xl/hub:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-6 @5xl/hub:col-span-2">
        {champion ? (
          <StageCard>
            <p className="font-display text-4xl uppercase" data-testid="champion" role="status">
              <TeamLink
                competition={competition}
                teamId={champion.id}
                className="flex items-center gap-3"
              >
                <Trophy aria-hidden="true" className="size-9 shrink-0 text-volt" />
                <TeamMark team={champion} size="lg" />
                <FormattedMessage id="competition.champion" values={{ team: teamName(champion) }} />
              </TeamLink>
            </p>
          </StageCard>
        ) : null}

        {manages && settingUp(championship) ? (
          <Section
            title={intl.formatMessage({ id: 'championship.setup.title' })}
            help={intl.formatMessage({ id: 'championship.setup.help' })}
          >
            <SetupSteps championship={championship} />
          </Section>
        ) : null}

        <Notices championship={championship} />

        <NumbersCard championship={championship} numbers={numbers} />

        <ChampionshipMedia championship={championship} />

        {attention.length > 0 ? (
          <Section title={intl.formatMessage({ id: 'attention.title' })}>
            <ul
              className="flex flex-col divide-y divide-border rounded-2xl border border-warning"
              data-testid="attention"
            >
              {attention.map((item) => (
                <li key={item.kind}>
                  <Link
                    to={attentionArea(item.kind)}
                    params={{ competitionId: competition.id }}
                    className="flex min-h-12 items-center gap-3 px-3 py-2 hover:bg-surface-muted"
                  >
                    <AlertTriangle aria-hidden="true" className="size-5 shrink-0 text-warning" />
                    <span className="min-w-0 flex-1">
                      <FormattedMessage
                        id={attentionText[item.kind]}
                        values={
                          item.kind === 'tie'
                            ? { stage: item.stageName }
                            : item.kind === 'suspended' || item.kind === 'shortRosters'
                              ? { count: item.count }
                              : { count: item.games.length }
                        }
                      />
                    </span>
                    {/* What is waiting for a date says so in the words used wherever a game is scheduled. */}
                    {item.kind === 'noDate' || item.kind === 'postponed' ? (
                      <span className="flex shrink-0 items-center gap-1 text-sm font-semibold">
                        <CalendarClock aria-hidden="true" className="size-4" />
                        <FormattedMessage id="game.schedule" />
                      </span>
                    ) : (
                      <ChevronRight aria-hidden="true" className="size-4 text-text-muted" />
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <div className="grid grid-cols-1 gap-6 @3xl/hub:grid-cols-2">
          <Section title={intl.formatMessage({ id: 'championship.upcoming' })}>
            {upcoming.length === 0 ? (
              <p className="text-sm text-text-muted">
                <FormattedMessage id="championship.upcoming.none" />
              </p>
            ) : (
              <ul className="flex flex-col gap-2">{upcoming.map(row)}</ul>
            )}
          </Section>
          <Section title={intl.formatMessage({ id: 'championship.latest' })}>
            {latest.length === 0 ? (
              <p className="text-sm text-text-muted">
                <FormattedMessage id="championship.latest.none" />
              </p>
            ) : (
              <ul className="flex flex-col gap-2">{latest.map(row)}</ul>
            )}
          </Section>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        {table ? (
          <Section title={table.stage.name}>
            <StandingsTable
              complete={table.complete}
              rows={table.tables[0]?.rows ?? []}
              teams={teams}
              zones={zonesFor(table.stage.id)}
              caption={table.stage.name}
              testId="overview-standings"
              shootouts={isTableStage(table.stage) && table.stage.shootout !== undefined}
              teamLink={(teamId, content) => (
                <TeamLink
                  competition={competition}
                  teamId={teamId}
                  className="flex min-h-11 min-w-0 items-center gap-2"
                >
                  {content}
                </TeamLink>
              )}
            />
          </Section>
        ) : null}
        {topScorers.length > 0 ? (
          <Section
            title={intl.formatMessage({ id: 'championship.topScorers' })}
            action={
              <Link
                to="/app/campeonatos/$competitionId/artilharia"
                params={{ competitionId: competition.id }}
                className="text-sm font-semibold underline"
              >
                <FormattedMessage id="championship.topScorers.all" />
              </Link>
            }
          >
            <ScorerList championship={championship} rows={topScorers} testId="overview-scorers" />
          </Section>
        ) : null}
      </div>

      {manages ? gameSheets.sheets : null}
    </div>
  )
}

/**
 * What changed for the viewer's team since they last looked: games moved, a
 * W.O., a decision about the team, a format change. Read here; delivery to
 * phones waits for the real backend.
 */
function Notices({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const viewer = useViewer()
  const { competition } = championship
  const log = useCompetitionLog(competition.id)
  const seen = useNoticesSeen(competition.id, viewer.playerId)
  const describe = useDescribeEntry(championship)
  const unread = noticesFor({
    playerId: viewer.playerId,
    teams: competition.teams,
    log,
    seenAt: seen?.seenAt,
  })
  const onTeam = competition.teams.some((team) => teamRoster(team).includes(viewer.playerId))
  if (!onTeam) return null
  return (
    <Section
      title={intl.formatMessage({ id: 'notices.title' })}
      action={
        unread.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            data-testid="notices-read"
            onClick={() => {
              void markNoticesSeen({ competitionId: competition.id })
            }}
          >
            <FormattedMessage id="notices.markRead" />
          </Button>
        ) : null
      }
    >
      {unread.length === 0 ? (
        <p className="text-sm text-text-muted" data-testid="notices-none">
          <FormattedMessage id="notices.none" />
        </p>
      ) : (
        <ol
          className="divide-y divide-border rounded-2xl border border-action"
          data-testid="notices"
          aria-label={intl.formatMessage({ id: 'notices.count' }, { count: unread.length })}
        >
          {unread.slice(0, 6).map((entry) => (
            <LogLine
              key={entry.id}
              entry={entry}
              describe={describe}
              competitionId={competition.id}
            />
          ))}
        </ol>
      )}
      <Link
        to="/app/campeonatos/$competitionId/historico"
        params={{ competitionId: competition.id }}
        className="self-start text-sm font-semibold underline"
      >
        <FormattedMessage id="notices.all" />
      </Link>
    </Section>
  )
}

/** The championship's newest photos and videos, for a championship that has a group to keep them. */
function ChampionshipMedia({ championship }: { championship: Championship }) {
  const scope = useChampionshipMediaScope(championship)
  return scope === undefined ? null : <Highlights scope={scope} />
}

function Highlights({ scope }: { scope: MediaScope }) {
  const intl = useIntl()
  const media = useMediaOf(scope.groupId, scope.context)
  const competitionId =
    scope.context.kind === 'competition' ? scope.context.competitionId : undefined
  return (
    <MediaHighlights
      scope={scope}
      media={media}
      title={intl.formatMessage({ id: 'media.rail.title' })}
      {...(competitionId === undefined
        ? {}
        : { all: { to: '/app/campeonatos/$competitionId/midia', params: { competitionId } } })}
    />
  )
}
