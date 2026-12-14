import {
  currentPhase,
  defaultLedgerSettings,
  isTableStage,
  ledgerAccess,
  type CompetitionId,
  type GroupId,
  type Phase,
  type ReviewAbout,
  type StageState,
  type TeamId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { Suspense, useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { FieldHelp } from '@/components/ui/field'
import {
  useGroup,
  useGroupMoney,
  useSeriesCompetitions,
  useSeries,
  useStanding,
  useViewer,
} from '@/lib/data'
import { StandingsTable } from '@/lib/competition/standings-table'
import { type Championship } from '@/lib/competition/use-championship'
import { useZonesFor } from '@/lib/competition/zones'
import { useFormat } from '@/lib/format'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { Tile } from '../../../-shared/ledger/balances'
import { championshipAbout } from '../../../-shared/reviews/eligibility'
import { ReviewsCard } from '../../../-shared/reviews/session-reviews-card'
import { useMoneyZone, viewMoneyInput } from '../../../-shared/whole-money'
import { groupLetter } from '../-shared/group-letter'
import { PhaseStatusText } from '../-shared/phase-nav'
import { ScorerList } from '../-shared/scorer-list'
import { TeamLink } from '../-shared/team-link'
import { TeamMark } from '../-shared/team-mark'

/* A card with nothing to show says so, or offers its first action. */

const areas = {
  games: '/app/campeonatos/$competitionId/jogos',
  schedule: '/app/campeonatos/$competitionId/agenda',
  teams: '/app/campeonatos/$competitionId/times',
  scorers: '/app/campeonatos/$competitionId/artilharia',
  ledger: '/app/campeonatos/$competitionId/caixa',
} as const

const footLinkClass =
  '-mx-2 -mb-2 flex min-h-11 items-center justify-between gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'

export function AreaLink({
  area,
  competitionId,
  children,
}: {
  area: keyof typeof areas
  competitionId: CompetitionId
  children: ReactNode
}) {
  return (
    <Link
      to={areas[area]}
      params={{ competitionId }}
      data-testid={`overview-${area}`}
      className={footLinkClass}
    >
      {children}
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
    </Link>
  )
}

function PhaseLink({
  phase,
  competitionId,
  testId,
}: {
  phase: Phase
  competitionId: CompetitionId
  testId: string
}) {
  const content = (
    <>
      <FormattedMessage
        id={phase.shape === 'table' ? 'phases.open.table' : 'phases.open.bracket'}
      />
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
    </>
  )
  const link = {
    params: { competitionId },
    search: { fase: phase.stage.id },
    'data-testid': testId,
    className: footLinkClass,
  }
  return phase.shape === 'table' ? (
    <Link to="/app/campeonatos/$competitionId/tabela" {...link}>
      {content}
    </Link>
  ) : (
    <Link to="/app/campeonatos/$competitionId/chave" {...link}>
      {content}
    </Link>
  )
}

export function CardTitle({ children, help }: { children: string; help?: string }) {
  const title = (
    <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">{children}</h2>
  )
  return help === undefined ? (
    title
  ) : (
    <div className="flex items-center gap-1">
      {title}
      <FieldHelp label={children} help={help} />
    </div>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-text-muted">{children}</p>
}

export function GamesCard({
  title,
  empty,
  rows,
  foot,
  testId,
}: {
  title: string
  empty: ReactNode
  rows: readonly ReactNode[]
  foot: ReactNode
  testId: string
}) {
  return (
    <Card className="flex flex-col gap-3" data-testid={testId}>
      <CardTitle>{title}</CardTitle>
      {rows.length === 0 ? <Empty>{empty}</Empty> : <ul className="flex flex-col gap-2">{rows}</ul>}
      {foot}
    </Card>
  )
}

/** Leading to its page for the group's people. */
function TeamChip({ championship, teamId }: { championship: Championship; teamId: TeamId }) {
  const teamName = useTeamName()
  return (
    <TeamLink
      competition={championship.competition}
      teamId={teamId}
      className="inline-flex min-h-11 max-w-full min-w-0 items-center gap-2 font-semibold"
    >
      <TeamMark team={championship.teams.get(teamId)} zoomable={false} />
      <span className="min-w-0 truncate">{teamNameById(teamName, championship.teams, teamId)}</span>
    </TeamLink>
  )
}

function TeamList({
  championship,
  teamIds,
}: {
  championship: Championship
  teamIds: readonly TeamId[]
}) {
  return (
    <ul className="flex flex-wrap gap-x-4">
      {teamIds.map((teamId) => (
        <li key={teamId} className="min-w-0">
          <TeamChip championship={championship} teamId={teamId} />
        </li>
      ))}
    </ul>
  )
}

/** Who a bracket has sent home: a knockout's beaten teams, a double elimination's twice-beaten. */
function eliminated(state: StageState): Set<TeamId> {
  const out = new Set<TeamId>()
  const ties =
    state.stage.kind === 'doubleElimination'
      ? [...state.lower.flat(), ...(state.complete ? state.grandFinal.slice(-1) : [])]
      : state.bracket.flat().filter((tie) => !tie.third)
  for (const tie of ties) {
    if (tie.loser !== null && tie.loser !== undefined) out.add(tie.loser)
  }
  return out
}

export function StandingCard({
  championship,
  phases,
  manages,
}: {
  championship: Championship
  phases: readonly Phase[]
  manages: boolean
}) {
  const intl = useIntl()
  const { competition, view, teams } = championship
  const season = useSeriesCompetitions(competition.series?.seriesId, competition.groupId)
  const zonesFor = useZonesFor(competition, season, useSeries(competition.series?.seriesId))
  const phase = currentPhase(phases)
  const state = phase === undefined ? undefined : view.stages[phase.index]
  const title = intl.formatMessage({ id: 'championship.standing.title' })

  let body: ReactNode
  if (competition.teams.length === 0) {
    body = (
      <>
        <Empty>
          <FormattedMessage id="championship.standing.noTeams" />
        </Empty>
        {manages ? (
          <AreaLink area="teams" competitionId={competition.id}>
            <FormattedMessage id="championship.standing.addTeams" />
          </AreaLink>
        ) : null}
      </>
    )
  } else if (phase === undefined || state?.entrants === undefined) {
    body = (
      <Empty>
        <FormattedMessage id="stage.pending.why" />
      </Empty>
    )
  } else if (phase.shape === 'table') {
    body = (
      <>
        {state.tables.map(({ rows }, group) => {
          const caption =
            state.tables.length > 1
              ? intl.formatMessage({ id: 'championship.group' }, { letter: groupLetter(group) })
              : state.stage.name
          return (
            <div key={group} className="flex min-w-0 flex-col gap-1">
              {state.tables.length > 1 ? (
                <h3 className="text-sm font-semibold">{caption}</h3>
              ) : null}
              <StandingsTable
                complete={state.complete}
                rows={rows}
                teams={teams}
                zones={zonesFor(state.stage.id)}
                caption={caption}
                testId={`overview-standings-${String(group)}`}
                shootouts={isTableStage(state.stage) && state.stage.shootout !== undefined}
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
            </div>
          )
        })}
        <PhaseLink phase={phase} competitionId={competition.id} testId="overview-standing-open" />
      </>
    )
  } else {
    const out = eliminated(state)
    const alive = state.entrants.filter((teamId) => !out.has(teamId) && !view.withdrawn.has(teamId))
    body = (
      <>
        <div className="flex flex-col">
          <h3 className="text-sm font-semibold">
            <FormattedMessage id="championship.standing.alive" />
          </h3>
          <TeamList championship={championship} teamIds={alive} />
        </div>
        <div className="flex flex-col">
          <h3 className="text-sm font-semibold">
            <FormattedMessage id="championship.standing.out" />
          </h3>
          {out.size === 0 ? (
            <Empty>
              <FormattedMessage id="championship.standing.none" />
            </Empty>
          ) : (
            <TeamList championship={championship} teamIds={[...out]} />
          )}
        </div>
        <PhaseLink phase={phase} competitionId={competition.id} testId="overview-standing-open" />
      </>
    )
  }

  return (
    <Card className="flex flex-col gap-3" data-testid="overview-standing">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <CardTitle>{title}</CardTitle>
        {phase !== undefined && phases.length > 1 ? (
          <span className="text-sm text-text-muted">{phase.stage.name}</span>
        ) : null}
      </div>
      {body}
    </Card>
  )
}

const placesShown = 4

export function PhasesCard({
  championship,
  phases,
}: {
  championship: Championship
  phases: readonly Phase[]
}) {
  const intl = useIntl()
  const competitionId = championship.competition.id
  return (
    <Card className="flex flex-col gap-3" data-testid="overview-phases">
      <CardTitle help={intl.formatMessage({ id: 'phases.help' })}>
        {intl.formatMessage({ id: 'phases.title' })}
      </CardTitle>
      <ol className="flex flex-col divide-y divide-border">
        {phases.map((phase, index) => (
          <li
            key={phase.stage.id}
            className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0"
            data-testid={`overview-phase-${phase.stage.id}`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="min-w-0 font-semibold">
                <FormattedMessage
                  id="phases.numbered"
                  values={{ number: index + 1, name: phase.stage.name }}
                />
              </h3>
              <span className="shrink-0 text-sm text-text-muted">
                <PhaseStatusText phase={phase} championship={championship} />
              </span>
            </div>
            {phase.status === 'upcoming' ? (
              <Empty>
                <FormattedMessage id="stage.pending.why" />
              </Empty>
            ) : null}
            {phase.status === 'done' ? (
              <dl className="flex flex-col gap-2 text-sm">
                {phase.last && phase.placing.length > 1 ? (
                  <div>
                    <dt className="text-text-muted">
                      <FormattedMessage id="phases.placing" />
                    </dt>
                    <dd>
                      <ol className="flex flex-col">
                        {phase.placing.slice(0, placesShown).map((teamId, place) => (
                          <li key={teamId} className="flex min-w-0 items-center gap-2">
                            <span className="w-6 shrink-0 text-text-muted tabular-nums">
                              <FormattedMessage id="phases.place" values={{ place: place + 1 }} />
                            </span>
                            <TeamChip championship={championship} teamId={teamId} />
                          </li>
                        ))}
                      </ol>
                    </dd>
                  </div>
                ) : phase.winners.length > 0 ? (
                  <div>
                    <dt className="text-text-muted">
                      <FormattedMessage
                        id="phases.winner"
                        values={{ count: phase.winners.length }}
                      />
                    </dt>
                    <dd>
                      <TeamList championship={championship} teamIds={phase.winners} />
                    </dd>
                  </div>
                ) : phase.shape === 'table' ? (
                  <Empty>
                    <FormattedMessage id="phases.level" />
                  </Empty>
                ) : null}
                {!phase.last && phase.through.length > 0 ? (
                  <div>
                    <dt className="text-text-muted">
                      <FormattedMessage id="phases.through" />
                    </dt>
                    <dd>
                      <TeamList championship={championship} teamIds={phase.through} />
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
            {phase.status === 'upcoming' ? null : (
              <PhaseLink
                phase={phase}
                competitionId={competitionId}
                testId={`overview-phase-open-${phase.stage.id}`}
              />
            )}
          </li>
        ))}
      </ol>
    </Card>
  )
}

/** The top scorers, with the way to the whole list. */
export function ScorersCard({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const rows = championship.scorers.slice(0, 5)
  return (
    <Card className="flex flex-col gap-3" data-testid="overview-scorers-card">
      <CardTitle>{intl.formatMessage({ id: 'championship.topScorers' })}</CardTitle>
      {rows.length === 0 ? (
        <Empty>
          <FormattedMessage id="championship.scorers.none" />
        </Empty>
      ) : (
        <ScorerList championship={championship} rows={rows} testId="overview-scorers" />
      )}
      <AreaLink area="scorers" competitionId={championship.competition.id}>
        <FormattedMessage id="championship.card.scorers" />
      </AreaLink>
    </Card>
  )
}

/**
 * Under the caixa's own rules: the numbers count only what this person may
 * see, and what is still owed is for who sees everyone. Base register only.
 */
export function LedgerCard({
  competitionId,
  groupId,
}: {
  competitionId: CompetitionId
  /** Absent: no caixa, and the card says so. */
  groupId: GroupId | undefined
}) {
  const intl = useIntl()
  if (groupId !== undefined) return <GroupLedger competitionId={competitionId} groupId={groupId} />
  return (
    <Card className="flex flex-col gap-3" data-testid="overview-ledger-card">
      <CardTitle>{intl.formatMessage({ id: 'embedded.ledger' })}</CardTitle>
      <Empty>
        <FormattedMessage id="embedded.ledger.noGroup" />
      </Empty>
    </Card>
  )
}

function GroupLedger({
  competitionId,
  groupId,
}: {
  competitionId: CompetitionId
  groupId: GroupId
}) {
  const intl = useIntl()
  const viewer = useViewer().playerId
  const group = useGroup(groupId)
  const { standing } = useStanding(groupId, viewer)
  const access = ledgerAccess(standing, group?.ledger ?? defaultLedgerSettings)

  /* Someone from outside the group keeps the card's place, reads why it is empty, and asks nothing. */
  if (access.sees === 'none') {
    return (
      <Card className="flex flex-col gap-3" data-testid="overview-ledger-card">
        <CardTitle>{intl.formatMessage({ id: 'embedded.ledger' })}</CardTitle>
        <Empty>
          <FormattedMessage id="embedded.ledger.none" />
        </Empty>
      </Card>
    )
  }
  return (
    <Card className="flex flex-col gap-3" data-testid="overview-ledger-card">
      <CardTitle>{intl.formatMessage({ id: 'embedded.ledger' })}</CardTitle>
      <Suspense fallback={<div className="min-h-16" aria-hidden="true" />}>
        <LedgerFigures competitionId={competitionId} groupId={groupId} />
      </Suspense>
      <AreaLink area="ledger" competitionId={competitionId}>
        <FormattedMessage id="championship.card.ledger" />
      </AreaLink>
    </Card>
  )
}

/**
 * The championship's view of the caixa as the server counted it for this
 * reader (`groupMoney`), the same question its caixa asks: what was spent,
 * and what players still miss to who sees everyone's money.
 */
function LedgerFigures({
  competitionId,
  groupId,
}: {
  competitionId: CompetitionId
  groupId: GroupId
}) {
  const intl = useIntl()
  const format = useFormat()
  const zone = useMoneyZone(groupId)
  const view = useMemo(
    () => ({ scope: { kind: 'competition' as const, id: competitionId } }),
    [competitionId],
  )
  const answer = useGroupMoney(viewMoneyInput(groupId, view, zone)).data
  const served = answer?.inView
  if (answer === undefined || served === undefined) {
    return (
      <Empty>
        <FormattedMessage id="ledger.money.failed" />
      </Empty>
    )
  }
  if (served.entries === 0) {
    return (
      <Empty>
        <FormattedMessage id="embedded.ledger.empty" />
      </Empty>
    )
  }
  /* Everyone's balances come only to who sees everything: only they get what is missing. */
  const pending = served.balances.reduce((sum, row) => sum + Math.max(row.balance, 0), 0)
  return (
    <div className="grid grid-cols-2 gap-2">
      <Tile
        label={intl.formatMessage({ id: 'embedded.ledger.spent' })}
        value={format.money(served.spent)}
      />
      {answer.sees === 'everything' ? (
        <Tile
          label={intl.formatMessage({ id: 'embedded.ledger.pending' })}
          value={format.money(pending)}
          tone={pending > 0 ? 'warning' : 'positive'}
        />
      ) : null}
    </div>
  )
}

export function ReviewsBlock({ championship }: { championship: Championship }) {
  const { groupId } = championship.competition
  return groupId === undefined ? (
    <ReviewsOutside />
  ) : (
    <MemberReviews championship={championship} groupId={groupId} />
  )
}

function ReviewsOutside() {
  return (
    <Card className="flex flex-col gap-3" data-testid="session-reviews">
      <h2 className="font-semibold">
        <FormattedMessage id="review.session.title" />
      </h2>
      <Empty>
        <FormattedMessage id="championship.reviews.groupOnly" />
      </Empty>
    </Card>
  )
}

function MemberReviews({
  championship,
  groupId,
}: {
  championship: Championship
  groupId: GroupId
}) {
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  /* A review is a view of the group's people by the group's people. */
  if (standing === 'outsider') return <ReviewsOutside />
  return <GroupReviews championship={championship} groupId={groupId} />
}

function GroupReviews({ championship, groupId }: { championship: Championship; groupId: GroupId }) {
  /* Who took part is read from the championship's own games, which this screen holds. */
  const history = useMemo(() => championshipAbout(championship), [championship])
  const competitionId = championship.competition.id
  const about = useMemo<ReviewAbout>(
    () => ({ kind: 'competition', competitionId }),
    [competitionId],
  )
  return (
    <ReviewsCard
      groupId={groupId}
      about={about}
      history={history}
      allDone="review.competition.allDone"
      empty={<FormattedMessage id="championship.reviews.none" />}
    />
  )
}
