import {
  abandonmentOf,
  PostponeReason,
  manualStages,
  planOf,
  type Match,
  type StageId,
  type TeamId,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import {
  CalendarClock,
  CalendarX2,
  Ellipsis,
  ListChecks,
  ListX,
  Plus,
  Rows3,
  Users,
  Wand2,
} from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { ComboboxMenu } from '@/components/ui/combobox'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuGroup, MenuItem } from '@/components/ui/menu'
import { planGames, useNow } from '@/lib/data'
import { FixtureRow } from '@/lib/competition/fixture-row'
import { settledTies } from '@/lib/competition/tie-of'
import { type Championship } from '@/lib/competition/use-championship'
import { ViewMenu, type ViewOption } from '../../../-shared/view-menu'
import { useCourts } from '../-shared/championship-hub'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { groupLetter } from '../-shared/group-letter'
import { AddGameSheet } from './-index/add-game-sheet'
import { AutoScheduleSheet } from '../-shared/auto-schedule-sheet'
import { RoundScheduleSheet, openGamesOf, type RoundRef } from '../-shared/round-schedule-sheet'
import { GameMenu, useGameSheets } from '../-shared/game-menu'
import { pageHead } from '@/lib/head'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { TeamMark } from '../-shared/team-mark'
import { gameRoundName, roundKey, roundText } from '@/lib/competition/round-name'
import { dot } from '@/lib/punctuation'
import {
  ConflictsButton,
  ConflictsSummaryButton,
  useConflictsSheet,
  useScheduleConflicts,
} from '../-shared/conflicts'

export const Route = createFileRoute('/app/campeonatos/$competitionId/jogos/')({
  head: () => pageHead({ title: 'meta.competition.games.title' }),
  component: GamesScreen,
})

type GamesView = 'all' | 'pending' | 'discarded'

const views: readonly ViewOption<GamesView>[] = [
  { value: 'all', label: 'games.view.all', icon: Rows3 },
  { value: 'pending', label: 'games.view.pending', icon: ListChecks },
  { value: 'discarded', label: 'games.view.discarded', icon: ListX },
]

function GamesScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="games">
      {(championship, manages) => <Games championship={championship} manages={manages} />}
    </ChampionshipScreen>
  )
}

function Games({ championship, manages }: { championship: Championship; manages: boolean }) {
  const teamName = useTeamName()
  const intl = useIntl()
  const nowMs = Date.parse(useNow())
  const { competition, matches, view, teams } = championship
  const settled = settledTies(view)
  const courts = useCourts(competition)
  const [shown, setShown] = useState<GamesView>('all')
  const [stageId, setStageId] = useState<string>('all')
  const [teamId, setTeamId] = useState<string>('all')
  const gameSheets = useGameSheets(championship)
  const [adding, setAdding] = useState(false)
  /* The round being given a new day, or scheduled automatically; kept while its sheet closes. */
  const [rescheduling, setRescheduling] = useState<{
    round: RoundRef
    how: 'day' | 'auto'
    open: boolean
  }>()
  const waiting = matches.filter(
    (match) => !match.scheduledAt && match.status === 'scheduled' && !championship.played(match),
  )
  const conflicts = useScheduleConflicts(championship)
  const conflictsSheet = useConflictsSheet({
    championship,
    conflicts,
    courts,
    manages,
    onSchedule: gameSheets.schedule,
    onRound: (match) => {
      const round = roundOfGame(match)
      if (round) setRescheduling({ round, how: 'day', open: true })
    },
  })

  /** The round a game is listed under, as its section names it. */
  function roundOfGame(match: Match): RoundRef | undefined {
    if (match.context.kind !== 'competition') return undefined
    const { stageId: stage, round } = match.context
    const name = gameRoundName(view, match)
    return {
      stageId: stage,
      round,
      key: roundKey(name, round),
      title: [
        competition.stages.length > 1
          ? competition.stages.find((row) => row.id === stage)?.name
          : undefined,
        name === undefined ? undefined : roundText(intl, name),
      ]
        .filter(Boolean)
        .join(dot),
    }
  }

  function pending(match: Match): boolean {
    if (match.status === 'discarded' || championship.played(match)) return false
    return (
      match.scheduledAt === undefined ||
      conflicts.byGame.has(match.id) ||
      Date.parse(match.scheduledAt) + competition.matchMinutes * 60_000 < nowMs
    )
  }

  const filtered = matches.filter(
    (match) =>
      match.context.kind === 'competition' &&
      (shown === 'discarded' ? match.status === 'discarded' : match.status !== 'discarded') &&
      (shown !== 'pending' || pending(match)) &&
      (stageId === 'all' || match.context.stageId === stageId) &&
      (teamId === 'all' || match.homeTeamId === teamId || match.awayTeamId === teamId),
  )
  /* Stage, then group, then round. */
  const sections = new Map<
    string,
    { title: string; stageId: StageId; round: number; key: string; games: Match[] }
  >()
  for (const match of filtered) {
    if (match.context.kind !== 'competition') continue
    /* A knockout round is called by its name ("Mata-mata · Final"), a table's by its number. */
    const ref = roundOfGame(match)
    if (ref === undefined) continue
    const key = `${ref.stageId}/${ref.key}`
    const section = sections.get(key) ?? { ...ref, games: [] }
    section.games.push(match)
    sections.set(key, section)
  }
  const canAdd = manages && manualStages(competition).length > 0

  function postponeRound(games: readonly Match[], reason: PostponeReason): void {
    const open = games.filter(
      (match) => match.status === 'scheduled' && !championship.played(match),
    )
    void planGames({
      competitionId: competition.id,
      plans: open.map((match) => ({
        matchId: match.id,
        after: { ...planOf(match), scheduledAt: null, postponed: reason },
      })),
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2" data-testid="games-toolbar">
        <ViewMenu
          value={shown}
          onValueChange={setShown}
          options={views}
          about="games.view"
          testId="games-view"
        />
        <ConflictsSummaryButton
          conflicts={conflicts}
          onOpen={() => {
            conflictsSheet.open()
          }}
        />
        {competition.stages.length > 1 ? (
          <ComboboxMenu
            label={intl.formatMessage({ id: 'games.stage' })}
            testId="games-stage"
            value={stageId}
            options={[
              { value: 'all', label: intl.formatMessage({ id: 'games.stage.all' }) },
              ...competition.stages.map((stage) => ({ value: stage.id, label: stage.name })),
            ]}
            onValueChange={setStageId}
            trigger={
              <button
                type="button"
                className={chipClass(stageId !== 'all')}
                data-testid="games-stage"
              >
                {stageId === 'all'
                  ? intl.formatMessage({ id: 'games.stage.all' })
                  : competition.stages.find((stage) => stage.id === stageId)?.name}
              </button>
            }
          />
        ) : null}
        <ComboboxMenu
          label={intl.formatMessage({ id: 'games.team' })}
          testId="games-team"
          value={teamId}
          options={[
            { value: 'all', label: intl.formatMessage({ id: 'games.team.all' }) },
            ...competition.teams.map((team) => ({
              value: team.id,
              label: teamName(team),
              media: <TeamMark team={team} />,
            })),
          ]}
          onValueChange={setTeamId}
          trigger={
            <button type="button" className={chipClass(teamId !== 'all')} data-testid="games-team">
              {teamId === 'all' ? (
                <Users aria-hidden="true" className="size-4" />
              ) : (
                <TeamMark team={teams.get(teamId as TeamId)} />
              )}
              {teamId === 'all'
                ? intl.formatMessage({ id: 'games.team.all' })
                : teamNameById(teamName, teams, teamId as TeamId)}
            </button>
          }
        />
        {canAdd ? (
          <Button
            size="sm"
            className="ml-auto"
            data-testid="games-add"
            onClick={() => {
              setAdding(true)
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            <FormattedMessage id="games.add" />
          </Button>
        ) : null}
      </div>

      {sections.size === 0 ? (
        <EmptyState
          title={intl.formatMessage({
            id: shown === 'pending' ? 'games.none.pending' : 'games.none',
          })}
        />
      ) : (
        [...sections.values()].map((section) => (
          <section
            key={`${section.stageId}/${section.key}`}
            className="flex flex-col gap-2"
          >
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
                {section.title}
              </h2>
              {manages && shown !== 'discarded' ? (
                <Menu
                  trigger={
                    <IconButton
                      label={intl.formatMessage(
                        { id: 'games.round.menu' },
                        { round: section.title },
                      )}
                      className="ml-auto"
                    >
                      <Ellipsis aria-hidden="true" />
                    </IconButton>
                  }
                >
                  {openGamesOf(championship, section).length > 0 ? (
                    <>
                      <MenuItem
                        icon={<CalendarClock className="size-4" />}
                        testId="round-reschedule"
                        onSelect={() => {
                          setRescheduling({ round: section, how: 'day', open: true })
                        }}
                      >
                        <FormattedMessage id="games.round.reschedule" />
                      </MenuItem>
                      {openGamesOf(championship, section).some(
                        (match) => match.scheduledAt === undefined,
                      ) ? (
                        <MenuItem
                          icon={<Wand2 className="size-4" />}
                          testId="round-auto"
                          onSelect={() => {
                            setRescheduling({ round: section, how: 'auto', open: true })
                          }}
                        >
                          <FormattedMessage id="games.round.auto" />
                        </MenuItem>
                      ) : null}
                    </>
                  ) : null}
                  <MenuGroup heading={<FormattedMessage id="games.round.postpone" />}>
                    {PostponeReason.options.map((reason) => (
                      <MenuItem
                        key={reason}
                        icon={<CalendarX2 className="size-4" />}
                        onSelect={() => {
                          postponeRound(section.games, reason)
                        }}
                      >
                        <FormattedMessage id={`postpone.${reason}`} />
                      </MenuItem>
                    ))}
                  </MenuGroup>
                </Menu>
              ) : null}
            </div>
            <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2 2xl:grid-cols-3">
              {section.games.map((match) => (
                <li key={match.id} className="min-w-0">
                  {match.context.kind === 'competition' && match.context.group !== undefined ? (
                    <p className="sr-only">
                      <FormattedMessage
                        id="championship.group"
                        values={{ letter: groupLetter(match.context.group) }}
                      />
                    </p>
                  ) : null}
                  <FixtureRow
                    match={match}
                    home={teams.get(match.homeTeamId)}
                    away={teams.get(match.awayTeamId)}
                    outcome={view.outcomes.get(match.id)}
                    abandoned={abandonmentOf(championship.events.get(match.id) ?? [])}
                    events={championship.events.get(match.id) ?? []}
                    tie={settled.get(match.id)}
                    courtName={
                      courts.find(
                        (court) =>
                          match.context.kind === 'competition' &&
                          court.id === match.context.courtId,
                      )?.name
                    }
                    conflicts={
                      conflicts.byGame.has(match.id) ? (
                        <ConflictsButton
                          count={conflicts.byGame.get(match.id)?.length ?? 0}
                          home={teamNameById(teamName, teams, match.homeTeamId)}
                          away={teamNameById(teamName, teams, match.awayTeamId)}
                          onOpen={() => {
                            conflictsSheet.open(match.id)
                          }}
                        />
                      ) : undefined
                    }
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
              ))}
            </ul>
          </section>
        ))
      )}

      {conflictsSheet.sheet}
      {manages ? (
        <>
          {gameSheets.sheets}
          {rescheduling === undefined ? null : (
            <>
              <RoundScheduleSheet
                open={rescheduling.open && rescheduling.how === 'day'}
                onOpenChange={(open) => {
                  setRescheduling({ ...rescheduling, open })
                }}
                championship={championship}
                courts={courts}
                round={rescheduling.round}
              />
              <AutoScheduleSheet
                key={`${rescheduling.round.stageId}/${rescheduling.round.key}`}
                open={rescheduling.open && rescheduling.how === 'auto'}
                onOpenChange={(open) => {
                  setRescheduling({ ...rescheduling, open })
                }}
                championship={championship}
                courts={courts}
                waiting={waiting}
                initialRound={rescheduling.round.round}
              />
            </>
          )}
          <AddGameSheet
            open={adding}
            onOpenChange={setAdding}
            championship={championship}
            courts={courts}
          />
        </>
      ) : null}
    </div>
  )
}
