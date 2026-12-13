import { type StageState, type TableRow, isTableStage } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { Dices } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Sheet } from '@/components/ui/sheet'
import { TextArea } from '@/components/ui/field'
import { issueRuling, useSeries, useSeriesCompetitions } from '@/lib/data'
import { StandingsTable } from '@/lib/competition/standings-table'
import { type Championship } from '@/lib/competition/use-championship'
import { useZonesFor } from '@/lib/competition/zones'
import { Section } from '../../../-shared/screen'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { groupLetter } from '../-shared/group-letter'
import { PhaseNav, shownPhase, usePhases } from '../-shared/phase-nav'
import { PhaseFlow } from '../-shared/phase-flow'
import { StageSearch } from '../-shared/stage-search'
import { TeamMark } from '../-shared/team-mark'
import { TeamLink } from '../-shared/team-link'
import { pageHead } from '@/lib/head'
import { teamNameById, useTeamName } from '@/lib/team-label'

export const Route = createFileRoute('/app/campeonatos/$competitionId/tabela/')({
  head: () => pageHead({ title: 'meta.competition.table.title' }),
  validateSearch: StageSearch,
  component: TablesScreen,
})

function TablesScreen() {
  const { competitionId } = Route.useParams()
  const { fase } = Route.useSearch()
  return (
    <ChampionshipScreen competitionId={competitionId} area="table">
      {(championship, manages) => (
        <Tables championship={championship} manages={manages} stageId={fase} />
      )}
    </ChampionshipScreen>
  )
}

function Tables({
  championship,
  manages,
  stageId,
}: {
  championship: Championship
  manages: boolean
  stageId: string | undefined
}) {
  const intl = useIntl()
  const { view, competition } = championship
  const season = useSeriesCompetitions(competition.series?.seriesId, competition.groupId)
  const zonesFor = useZonesFor(competition, season, useSeries(competition.series?.seriesId))
  const phases = usePhases(championship)
  const shown = shownPhase(phases, 'table', stageId)
  const states = view.stages.filter(
    (state) => isTableStage(state.stage) && state.stage.id === shown?.stage.id,
  )
  return (
    <div className="flex flex-col gap-6">
      <PhaseNav championship={championship} phases={phases} shown={shown} />
      {shown ? <PhaseFlow phase={shown} stages={competition.stages} /> : null}
      {states.map((state) => (
        <Section
          key={state.stage.id}
          title={state.stage.name}
          {...(state.stage.kind === 'swiss'
            ? { help: intl.formatMessage({ id: 'swiss.next' }) }
            : {})}
        >
          {state.entrants === undefined ? (
            <EmptyState
              title={intl.formatMessage({ id: 'stage.pending' })}
              description={intl.formatMessage({ id: 'stage.pending.why' })}
            />
          ) : (
            <>
              {state.stage.kind === 'swiss' ? (
                <SwissNotes championship={championship} state={state} />
              ) : null}
              <div
                className={
                  state.tables.length > 1
                    ? 'grid grid-cols-1 gap-6 lg:grid-cols-2 2xl:grid-cols-3'
                    : 'flex flex-col'
                }
              >
                {state.tables.map(({ rows }, group) => {
                  const caption =
                    state.tables.length > 1
                      ? intl.formatMessage(
                          { id: 'championship.group' },
                          { letter: groupLetter(group) },
                        )
                      : state.stage.name
                  return (
                    <div key={group} className="flex min-w-0 flex-col gap-2">
                      {state.tables.length > 1 ? (
                        <h3 className="font-semibold">{caption}</h3>
                      ) : null}
                      <StandingsTable
                        complete={state.complete}
                        rows={rows}
                        teams={championship.teams}
                        zones={zonesFor(state.stage.id)}
                        caption={caption}
                        testId={`standings-${String(group)}`}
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
                      {manages && state.complete ? (
                        <Lots championship={championship} state={state} group={group} rows={rows} />
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </Section>
      ))}
    </div>
  )
}

/** How pairing works is behind the stage's "?". */
function SwissNotes({
  championship,
  state,
}: {
  championship: Championship
  state: Championship['view']['stages'][number]
}) {
  const teamName = useTeamName()
  const round = state.byes.length
  return (
    <div className="flex flex-col gap-1 text-sm" data-testid="swiss-notes">
      <p className="font-semibold">
        <FormattedMessage id="swiss.round" values={{ round, total: state.swissRounds }} />
      </p>
      {state.byes.map((teamId, index) =>
        teamId ? (
          <p key={index} className="text-text-muted">
            <TeamLink
              competition={championship.competition}
              teamId={teamId}
              className="inline-flex min-h-11 items-center gap-2"
            >
              <TeamMark team={championship.teams.get(teamId)} zoomable={false} />
              <FormattedMessage
                id="swiss.bye"
                values={{
                  round: index + 1,
                  team: teamNameById(teamName, championship.teams, teamId),
                }}
              />
            </TeamLink>
          </p>
        ) : null,
      )}
    </div>
  )
}

/**
 * Teams nothing separates: an organizer draws lots, in the app or by hand,
 * and the order is a ruling with a reason. Confirmed: others act on it.
 */
function Lots({
  championship,
  state,
  group,
  rows,
}: {
  championship: Championship
  state: StageState
  group: number
  rows: readonly TableRow[]
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  const [order, setOrder] = useState<TableRow[]>([])
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const tied = rows.filter((row) => row.tied && !row.withdrawn)
  if (tied.length === 0) return null
  const rank = tied[0]?.rank
  const level = tied.filter((row) => row.rank === rank)

  function draw(): void {
    setOrder([...level].sort(() => Math.random() - 0.5))
  }

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        data-testid="lots-open"
        onClick={() => {
          draw()
          setReason(intl.formatMessage({ id: 'lots.reason.default' }))
          setOpen(true)
        }}
      >
        <Dices aria-hidden="true" className="size-4" />
        <FormattedMessage id="lots.open" />
      </Button>
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={open}
        onOpenChange={setOpen}
        title={intl.formatMessage({ id: 'lots.title' })}
        help={intl.formatMessage({ id: 'lots.description' })}
        footer={
          <Button
            pending={saving}
            disabled={reason.trim() === ''}
            data-testid="lots-confirm"
            onClick={() => {
              setSaving(true)
              void issueRuling({
                competitionId: championship.competition.id,
                reason: reason.trim(),
                body: {
                  kind: 'lots',
                  stageId: state.stage.id,
                  ...(state.stage.kind === 'groups' ? { group } : {}),
                  order: order.map((row) => row.teamId),
                },
              }).then((ok) => {
                setSaving(false)
                if (ok) setOpen(false)
              })
            }}
          >
            <FormattedMessage id="lots.confirm" />
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          <ol className="flex flex-col gap-1" data-testid="lots-order">
            {order.map((row, index) => (
              <li
                key={row.teamId}
                className="flex min-h-11 items-center gap-3 rounded-xl bg-surface-muted px-3"
              >
                <span className="font-display text-xl">{(rank ?? 1) + index}</span>
                <TeamMark team={championship.teams.get(row.teamId)} />
                <span className="font-semibold">
                  {teamNameById(teamName, championship.teams, row.teamId)}
                </span>
              </li>
            ))}
          </ol>
          <Button variant="secondary" onClick={draw}>
            <Dices aria-hidden="true" className="size-4" />
            <FormattedMessage id="lots.again" />
          </Button>
          <TextArea
            label={intl.formatMessage({ id: 'ruling.reason' })}
            value={reason}
            maxLength={280}
            onChange={(event) => {
              setReason(event.target.value)
            }}
          />
        </div>
      </Sheet>
    </>
  )
}
