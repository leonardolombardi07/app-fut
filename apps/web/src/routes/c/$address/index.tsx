import {
  competitionPlaces,
  placeCourts,
  abandonmentOf,
  displayName,
  planOf,
  presetIds,
  rowAt,
  type Competition,
  type QueryResult,
  isTableStage,
  isBracketStage,
} from '@repo/domain'
import { ApiRequestError } from '@repo/api-client'
import {
  CatchBoundary,
  Navigate,
  createFileRoute,
  redirect,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { Suspense, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { StageCard } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Segmented } from '@/components/ui/segmented'
import { NotFoundActions } from '@/lib/route-states'
import { StageBracket } from '@/lib/competition/stage-bracket'
import { FixtureRow } from '@/lib/competition/fixture-row'
import { settledTies } from '@/lib/competition/tie-of'
import { StandingsTable } from '@/lib/competition/standings-table'
import { useChampionshipOf, type Championship } from '@/lib/competition/use-championship'
import { useZonesFor } from '@/lib/competition/zones'
import { useChampionshipPage } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { absoluteUrl, shareOrCopy } from '@/lib/share'
import { pageHead } from '@/lib/head'
import { TeamNamesProvider, useTeamName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'

/*
 * Public championship page: tables, brackets, games and scorers, shareable
 * by link and read-only. No ratings, ties or ages ever reach it.
 * Reached by its id or by its own address (`/c/{slug}`), the id first. An
 * address it had leads to the one it has now, or to its id.
 */
export const Route = createFileRoute('/c/$address/')({
  /*
   * The body is drawn in the browser; the server runs only the loader, so a
   * chat app that fetches the address finds the championship's own preview.
   */
  ssr: 'data-only',
  loader: async ({ params }) => {
    /*
     * Only where the page is first served, asked of the API as the visitor:
     * the browser build drops this branch and the code with it. A later visit
     * within the app keeps the championship's card; the page itself names
     * the championship.
     */
    if (!import.meta.env.SSR || import.meta.env.VITE_PROTOTYPE !== '0') {
      return { preview: null, missing: false }
    }
    const { competitionPage } = await import('@/lib/link-preview/preview')
    const page = await competitionPage(params.address)
    /* Not permanent: the championship may take its old address back. */
    if (page?.kind === 'moved') {
      throw redirect({ to: '/c/$address', params: { address: page.address } })
    }
    /* No championship a stranger may see: its address is kept out of search. */
    if (page?.kind === 'missing') return { preview: null, missing: true }
    return { preview: page?.preview ?? null, missing: false }
  },
  head: ({ params, loaderData }) =>
    pageHead({
      title: 'meta.public.competition.title',
      description: 'meta.public.competition.description',
      path: `/c/${params.address}`,
      card: 'competition',
      hidden: loaderData?.missing === true,
      shared: loaderData?.preview,
    }),
  component: GatedCompetition,
})

/* Everything on it is its own answer, as a visitor reads it: no list of the app's is read. */
function GatedCompetition() {
  const { address } = Route.useParams()
  return (
    <CatchBoundary getResetKey={() => address} errorComponent={PageError}>
      <Suspense fallback={<PageSkeleton />}>
        <PublicCompetition />
      </Suspense>
    </CatchBoundary>
  )
}

/** No championship a visitor may see at this address; any other failure is the app's. */
function PageError({ error }: ErrorComponentProps) {
  if (error instanceof ApiRequestError && error.code === 'notFound') {
    return (
      <PageFrame>
        <Missing />
      </PageFrame>
    )
  }
  throw error
}

function PageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="flex min-h-dvh w-full flex-col gap-5 px-4 py-8 md:px-8"
      data-testid="competition-loading"
    >
      <div className="h-10 w-2/3 animate-pulse rounded-lg bg-surface-muted" />
      <div className="h-11 w-full max-w-md animate-pulse rounded-xl bg-surface-muted" />
      <div className="h-64 animate-pulse rounded-2xl bg-surface-muted" />
    </div>
  )
}

function PageFrame({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh w-full flex-col gap-5 px-4 py-8 md:px-8">
      {children}
      <p className="mt-auto pt-6 text-center text-xs text-text-muted">
        <FormattedMessage id="competition.public.footer" />
      </p>
    </main>
  )
}

function Missing() {
  const intl = useIntl()
  return (
    <EmptyState
      title={intl.formatMessage({ id: 'competition.missing' })}
      action={<NotFoundActions home="/" />}
    />
  )
}

function PublicCompetition() {
  const { address } = Route.useParams()
  const page = useChampionshipPage(address)
  const at = rowAt(page.rows.competitions, address)
  if (at?.by === 'former') {
    return <Navigate to="/c/$address" params={{ address: at.row.slug ?? at.row.id }} replace />
  }
  const competition = at?.row
  return (
    <PageFrame>
      {competition ? (
        <TeamNamesProvider place={{ kind: 'competition', competition }}>
          <Loaded competition={competition} rows={page.rows} />
        </TeamNamesProvider>
      ) : (
        <Missing />
      )}
    </PageFrame>
  )
}

type Tab = 'table' | 'bracket' | 'games' | 'scorers'

type PageRows = QueryResult<'championshipPage'>['rows']

function Loaded({ competition, rows }: { competition: Competition; rows: PageRows }) {
  const intl = useIntl()
  const teamName = useTeamName()
  const championship = useChampionshipOf(competition, rows.matches, rows.matchEvents, rows.rulings)
  const preset = presetIds.find((id) => id === competition.preset)
  const champion = championship.view.champion
    ? championship.teams.get(championship.view.champion)
    : undefined
  const tabs: Tab[] = [
    ...(competition.stages.some(isTableStage) ? (['table'] as const) : []),
    ...(competition.stages.some(isBracketStage) ? (['bracket'] as const) : []),
    'games',
    'scorers',
  ]
  const [tab, setTab] = useState<Tab>(tabs[0] ?? 'games')
  return (
    <>
      <StageCard>
        <p className="text-sm font-semibold tracking-wide text-on-stage-muted uppercase">
          <FormattedMessage id="competition.public.kicker" />
          {preset ? (
            <>
              {dot}
              <FormattedMessage id={`preset.${preset}.name`} />
            </>
          ) : null}
        </p>
        <h1 className="mt-1 font-display text-6xl leading-none uppercase">{competition.name}</h1>
        {champion ? (
          <p
            className="mt-3 flex items-center gap-3 font-display text-3xl text-volt uppercase"
            data-testid="champion"
          >
            <TeamMark team={champion} name={teamName(champion)} size="lg" />
            <FormattedMessage id="competition.champion" values={{ team: teamName(champion) }} />
          </p>
        ) : null}
      </StageCard>
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full md:w-auto md:min-w-96">
          <Segmented
            label={intl.formatMessage({ id: 'competition.tab' })}
            value={tab}
            onValueChange={setTab}
            options={tabs.map((value) => ({
              value,
              label: intl.formatMessage({ id: `public.tab.${value}` }),
            }))}
          />
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="md:ml-auto"
          data-testid="public-share"
          onClick={() => {
            void shareOrCopy({
              url: absoluteUrl(`/c/${competition.slug ?? competition.id}`),
              text: competition.name,
            })
          }}
        >
          <FormattedMessage id="competition.public.share" />
        </Button>
      </div>
      <h2 className="sr-only">
        <FormattedMessage id={`public.tab.${tab}`} />
      </h2>
      <PublicTab championship={championship} tab={tab} rows={rows} />
    </>
  )
}

function PublicTab({
  championship,
  tab,
  rows,
}: {
  championship: Championship
  tab: Tab
  rows: PageRows
}) {
  const intl = useIntl()
  /* All from the page's own answer, as a visitor reads it. */
  const players = useMemo(
    () => new Map(rows.players.map((player) => [player.id, player])),
    [rows.players],
  )
  const venues = rows.venues
  const { competition, view, teams, matches, events } = championship
  const settled = settledTies(view)
  const zonesFor = useZonesFor(
    competition,
    rows.competitions,
    rows.series.find((row) => row.id === competition.series?.seriesId),
  )
  /* Every venue's courts, named with their venue when there is more than one (section 18). */
  const listed = placeCourts(venues, competitionPlaces(competition))
  const courts = listed.flatMap(({ venue, courts: here }) =>
    here.map((court) => ({
      ...court,
      name: listed.length > 1 ? `${venue.name}${dot}${court.name}` : court.name,
    })),
  )
  if (tab === 'table') {
    return (
      <div className="flex flex-col gap-6">
        {view.stages.map((state) =>
          isBracketStage(state.stage) || !state.entrants ? null : (
            <section key={state.stage.id} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {state.tables.map(({ rows }, group) => (
                <StandingsTable
                  complete={state.complete}
                  key={group}
                  rows={rows}
                  teams={teams}
                  zones={zonesFor(state.stage.id)}
                  caption={state.stage.name}
                  testId={`public-standings-${String(group)}`}
                  shootouts={isTableStage(state.stage) && state.stage.shootout !== undefined}
                />
              ))}
            </section>
          ),
        )}
      </div>
    )
  }
  if (tab === 'bracket') {
    return (
      <div className="flex flex-col gap-6">
        {view.stages.map((state) =>
          isBracketStage(state.stage) && state.entrants ? (
            <StageBracket
              key={state.stage.id}
              state={{ ...state, entrants: state.entrants }}
              teams={teams}
              events={events}
            />
          ) : null,
        )}
      </div>
    )
  }
  if (tab === 'games') {
    return (
      <ol className="grid grid-cols-1 gap-2 lg:grid-cols-2 2xl:grid-cols-3">
        {matches
          .filter((match) => match.status !== 'discarded')
          .map((match) => (
            <li key={match.id} className="min-w-0">
              <FixtureRow
                match={match}
                home={teams.get(match.homeTeamId)}
                away={teams.get(match.awayTeamId)}
                outcome={view.outcomes.get(match.id)}
                abandoned={abandonmentOf(championship.events.get(match.id) ?? [])}
                events={championship.events.get(match.id) ?? []}
                tie={settled.get(match.id)}
                courtName={courts.find((court) => court.id === planOf(match).courtId)?.name}
              />
            </li>
          ))}
      </ol>
    )
  }
  return championship.scorers.length === 0 ? (
    <EmptyState title={intl.formatMessage({ id: 'competition.scorers.empty' })} />
  ) : (
    <ol className="divide-y divide-border rounded-2xl border border-border" data-testid="scorers">
      {championship.scorers.slice(0, 20).map((row, index) => {
        const player = players.get(row.playerId)
        return (
          <li key={row.playerId} className="flex min-h-12 items-center gap-3 px-3 py-2">
            <span className="w-6 text-center font-display text-xl text-text-muted">
              {index + 1}
            </span>
            <span className="min-w-0 flex-1 truncate font-semibold">
              {player ? displayName(player) : null}
            </span>
            <FormattedMessage id="competition.scorers.goals" values={{ count: row.goals }} />
          </li>
        )
      })}
    </ol>
  )
}
