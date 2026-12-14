import {
  GroupId,
  SeriesId,
  leagueSeasons,
  nextSeason,
  type Competition,
  type SeasonDivision,
  type Series,
  type TeamId,
} from '@repo/domain'
import { ApiRequestError } from '@repo/api-client'
import {
  CatchBoundary,
  Link,
  createFileRoute,
  useNavigate,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { ArrowDown, ArrowUp, ChevronRight, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import {
  cupSubject,
  intentProps,
  groupEventsByMatch,
  startSeason,
  useGroupCompetitions,
  useGroups,
  useMatches,
  useMatchEvents,
  useMemberships,
  useRulingsIn,
  useLeague,
  useSeriesCompetitions,
  useSeriesTable,
  useViewer,
} from '@/lib/data'
import { NotFound } from '../../-shared/not-found'
import { Screen, Section } from '../../-shared/screen'
import { pageHead } from '@/lib/head'
import { competitionTeamName } from '@/lib/team-label'

export const Route = createFileRoute('/app/ligas/$seriesId/')({
  head: () => pageHead({ title: 'meta.league.title' }),
  params: { parse: (raw) => ({ seriesId: SeriesId.parse(raw.seriesId) }) },
  component: SeriesScreen,
})

function SeriesScreen() {
  const { seriesId } = Route.useParams()
  return (
    <CatchBoundary getResetKey={() => seriesId} errorComponent={LeagueError}>
      <League seriesId={seriesId} />
    </CatchBoundary>
  )
}

/** No league this reader may see at this address; any other failure is the app's. */
function LeagueError({ error }: ErrorComponentProps) {
  if (error instanceof ApiRequestError && error.code === 'notFound') return <NotFound />
  throw error
}

function League({ seriesId }: { seriesId: SeriesId }) {
  const { series } = useLeague(seriesId)
  return series.groupId === undefined ? (
    <OpenSeries series={series} />
  ) : (
    <GroupSeries series={series} groupId={series.groupId} />
  )
}

type Season = {
  season: number
  /** Top division first. */
  divisions: { competition: Competition; champion: TeamId | undefined }[]
}

type Proposal = readonly SeasonDivision[]

/** A group's league is served whole (`seriesTable`): no game of any season is read here. */
function GroupSeries({ series, groupId }: { series: Series; groupId: GroupId }) {
  const table = useSeriesTable(series.id, groupId)
  const competitions = useGroupCompetitions(groupId)
  const seasons = useMemo(() => {
    const byId = new Map(competitions.map((row) => [row.id, row]))
    return table.seasons.map(({ season, divisions }): Season => ({
      season,
      divisions: divisions.flatMap(({ competitionId, champion }) => {
        const competition = byId.get(competitionId)
        return competition === undefined ? [] : [{ competition, champion }]
      }),
    }))
  }, [table, competitions])
  return <SeriesView series={series} seasons={seasons} proposal={table.next?.divisions} />
}

/**
 * A league of no group is not served (`seriesTable` is a group's): its
 * championships are each opened on the device, as a championship's page reads
 * them, until championships move to their own subjects.
 */
function OpenSeries({ series }: { series: Series }) {
  const competitions = useSeriesCompetitions(series.id, series.groupId)
  const ids = useMemo(() => competitions.map((row) => row.id), [competitions])
  const held = useMemo(() => ids.map(cupSubject), [ids])
  const all = useMatches(held)
  const matches = useMemo(
    () =>
      all.filter(
        (match) =>
          match.context.kind === 'competition' && ids.includes(match.context.competitionId),
      ),
    [all, ids],
  )
  const log = useMatchEvents(
    held,
    useMemo(() => matches.map((match) => match.id), [matches]),
  )
  const rulings = useRulingsIn(ids)
  const league = useMemo(
    () => leagueSeasons(series.id, competitions, matches, groupEventsByMatch(log), rulings),
    [series.id, competitions, matches, log, rulings],
  )
  const seasons = useMemo(
    () =>
      league.map(({ season, divisions }): Season => ({
        season,
        divisions: divisions.map(({ competition, view }) => ({
          competition,
          champion: view.champion,
        })),
      })),
    [league],
  )
  const [latest] = league
  const proposal = latest === undefined ? undefined : nextSeason(series, latest.divisions)
  return <SeriesView series={series} seasons={seasons} proposal={proposal} />
}

/** The next season proposed from the last one's tables, promotion and relegation shown before it starts. */
function SeriesView({
  series,
  seasons,
  proposal,
}: {
  series: Series
  seasons: readonly Season[]
  /** None until every division of the latest season is settled. */
  proposal: Proposal | undefined
}) {
  const intl = useIntl()
  const viewer = useViewer()
  const groups = useGroups()
  const memberships = useMemberships(series.groupId ?? GroupId.parse('none'))
  const manages = memberships.some(
    /* The league's group decides, whatever group the viewer has picked. */
    (row) => row.playerId === viewer.playerInGroup(series.groupId) && row.role === 'admin',
  )
  const latest = seasons[0]
  return (
    <Screen
      /* A league of one group wears it; an open league is nobody's. */
      group={series.groupId === undefined ? null : groups.find((row) => row.id === series.groupId)}
      title={series.name}
      back={
        series.groupId === undefined
          ? { to: '/app' }
          : { to: '/app/grupo/$groupId/campeonatos', params: { groupId: series.groupId } }
      }
    >
      <p className="text-sm text-text-muted" data-testid="series-movement">
        <FormattedMessage id="series.movement" values={{ count: series.movement }} />
      </p>
      {latest ? (
        <Section title={intl.formatMessage({ id: 'series.next' })}>
          {proposal ? (
            <NextSeason
              series={series}
              season={latest.season + 1}
              proposal={proposal}
              latest={latest}
              manages={manages}
            />
          ) : (
            <p className="text-sm text-text-muted" data-testid="series-waiting">
              <FormattedMessage id="series.next.waiting" />
            </p>
          )}
        </Section>
      ) : null}
      {seasons.map(({ season, divisions }) => (
        <Section key={season} title={intl.formatMessage({ id: 'series.season' }, { season })}>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {divisions.map(({ competition, champion: championId }) => {
              const champion = championId
                ? competition.teams.find((team) => team.id === championId)
                : undefined
              return (
                <li key={competition.id}>
                  <Link
                    to="/app/campeonatos/$competitionId"
                    params={{ competitionId: competition.id }}
                    {...intentProps(cupSubject(competition.id))}
                    className="flex min-h-20 items-center gap-3 rounded-2xl border border-border p-4 hover:bg-surface-muted"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm text-text-muted">
                        <FormattedMessage
                          id="series.division"
                          values={{ division: competition.series?.division ?? 1 }}
                        />
                      </span>
                      <span className="truncate font-semibold">{competition.name}</span>
                      {champion ? (
                        <span className="flex items-center gap-1 text-sm">
                          <Trophy aria-hidden="true" className="size-4" />
                          <FormattedMessage
                            id="series.champion"
                            values={{ team: competitionTeamName(intl, competition, champion) }}
                          />
                        </span>
                      ) : null}
                    </span>
                    <Badge tone={competition.status === 'running' ? 'positive' : 'neutral'}>
                      <FormattedMessage id={`competitions.status.${competition.status}`} />
                    </Badge>
                    <ChevronRight aria-hidden="true" className="size-5 text-text-muted" />
                  </Link>
                </li>
              )
            })}
          </ul>
        </Section>
      ))}
    </Screen>
  )
}

function NextSeason({
  series,
  season,
  proposal,
  latest,
  manages,
}: {
  series: Series
  season: number
  proposal: Proposal
  latest: Season
  manages: boolean
}) {
  const intl = useIntl()
  const navigate = useNavigate()
  const teamName = new Map(
    latest.divisions.flatMap(({ competition }) =>
      competition.teams.map(
        (team) => [team.id, competitionTeamName(intl, competition, team)] as const,
      ),
    ),
  )
  const [names, setNames] = useState(() =>
    proposal.map((row) =>
      intl.formatMessage(
        { id: 'series.next.defaultName' },
        { series: series.name, division: row.division, season },
      ),
    ),
  )
  const [saving, setSaving] = useState(false)
  return (
    <div className="flex flex-col gap-4" data-testid="next-season">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {proposal.map((division, index) => (
          <div
            key={division.division}
            className="flex flex-col gap-2 rounded-2xl border border-border p-4"
            data-testid={`next-division-${String(division.division)}`}
          >
            <h3 className="font-semibold">
              <FormattedMessage id="series.division" values={{ division: division.division }} />
            </h3>
            {manages ? (
              <TextField
                label={intl.formatMessage(
                  { id: 'series.next.name' },
                  { division: division.division },
                )}
                required
                value={names[index] ?? ''}
                maxLength={60}
                onChange={(event) => {
                  setNames(names.map((name, at) => (at === index ? event.target.value : name)))
                }}
              />
            ) : null}
            <ol className="flex flex-col gap-1 text-sm">
              {division.teamIds.map((teamId) => {
                const up = division.promoted.includes(teamId)
                const down = division.relegated.includes(teamId)
                return (
                  <li key={teamId} className="flex min-h-8 items-center gap-2">
                    <span className="flex-1">{teamName.get(teamId)}</span>
                    {up ? (
                      <Badge tone="positive">
                        <ArrowUp aria-hidden="true" className="size-3" />
                        <FormattedMessage id="series.next.promoted" />
                      </Badge>
                    ) : null}
                    {down ? (
                      <Badge tone="warning">
                        <ArrowDown aria-hidden="true" className="size-3" />
                        <FormattedMessage id="series.next.relegated" />
                      </Badge>
                    ) : null}
                  </li>
                )
              })}
            </ol>
          </div>
        ))}
      </div>
      {manages ? (
        <>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="series.next.explain" />
          </p>
          <Button
            className="self-start"
            pending={saving}
            disabled={names.some((name) => name.trim().length < 2)}
            data-testid="season-start"
            onClick={() => {
              setSaving(true)
              void startSeason({
                seriesId: series.id,
                season,
                names: names.map((name) => name.trim()),
              }).then((ids) => {
                setSaving(false)
                const [first] = ids ?? []
                if (first) {
                  void navigate({
                    to: '/app/campeonatos/$competitionId',
                    params: { competitionId: first },
                  })
                }
              })
            }}
          >
            <FormattedMessage id="series.next.start" values={{ season }} />
          </Button>
        </>
      ) : null}
    </div>
  )
}
