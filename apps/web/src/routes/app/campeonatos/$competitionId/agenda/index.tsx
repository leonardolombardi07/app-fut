import {
  abandonmentOf,
  allowedGameDays,
  clashesOf,
  gameDayProblem,
  matchEdits,
  planOf,
  slotsOf,
  type Match,
} from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { CalendarClock, GanttChart, List, UserCheck, Wand2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { planGames, useNow } from '@/lib/data'
import { FixtureRow } from '@/lib/competition/fixture-row'
import { settledTies } from '@/lib/competition/tie-of'
import { type Championship } from '@/lib/competition/use-championship'
import { useFormat } from '@/lib/format'
import { localDay } from '@/lib/local-time'
import { ViewMenu, type ViewOption } from '../../../-shared/view-menu'
import { useCourts } from '../-shared/championship-hub'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { AutoScheduleSheet } from '../-shared/auto-schedule-sheet'
import { GameMenu, useGameSheets } from '../-shared/game-menu'
import { RefereeSheet } from './-index/referee-sheet'
import { ScheduleGantt, type Placement } from './-index/schedule-gantt'
import { pageHead } from '@/lib/head'
import {
  ConflictsButton,
  ConflictsSummaryButton,
  useConflictsSheet,
  useScheduleConflicts,
} from '../-shared/conflicts'
import { StripArrows } from '@/components/ui/strip-arrows'
import { teamNameById, useTeamName } from '@/lib/team-label'

export const Route = createFileRoute('/app/campeonatos/$competitionId/agenda/')({
  head: () => pageHead({ title: 'meta.competition.schedule.title' }),
  component: ScheduleScreen,
})

type ScheduleView = 'courts' | 'list'

const views: readonly ViewOption<ScheduleView>[] = [
  { value: 'courts', label: 'schedule.view.courts', icon: GanttChart },
  { value: 'list', label: 'schedule.view.list', icon: List },
]

function ScheduleScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="schedule">
      {(championship, manages) => <Schedule championship={championship} manages={manages} />}
    </ChampionshipScreen>
  )
}

function midnight(instant: string | number): Date {
  const date = new Date(instant)
  date.setHours(0, 0, 0, 0)
  return date
}

function Schedule({ championship, manages }: { championship: Championship; manages: boolean }) {
  const intl = useIntl()
  const teamName = useTeamName()
  const navigate = useNavigate()
  const format = useFormat()
  const at = useNow()
  const { competition, matches, teams, view } = championship
  const settled = settledTies(view)
  const courts = useCourts(competition)
  const [shown, setShown] = useState<ScheduleView>(() =>
    window.matchMedia('(min-width: 30rem)').matches ? 'courts' : 'list',
  )
  const gameSheets = useGameSheets(championship)
  const [auto, setAuto] = useState(false)
  const [referees, setReferees] = useState(false)

  const live = matches.filter((match) => match.status !== 'discarded')
  const clashes = useMemo(
    () => clashesOf(slotsOf(live, competition.matchMinutes), competition),
    [live, competition],
  )
  const conflicts = useScheduleConflicts(championship)
  const conflictsSheet = useConflictsSheet({
    championship,
    conflicts,
    courts,
    manages,
    onSchedule: gameSheets.schedule,
  })
  const days = useMemo(() => {
    const counts = new Map<string, { day: Date; count: number }>()
    for (const match of live) {
      if (!match.scheduledAt) continue
      const day = midnight(match.scheduledAt)
      const key = localDay(day)
      counts.set(key, { day, count: (counts.get(key)?.count ?? 0) + 1 })
    }
    return [...counts.values()].sort((a, b) => a.day.getTime() - b.day.getTime())
  }, [live])
  /* Today, kept inside the championship's dates: a day shown is a day games can go to. */
  const now = midnight(at)
  const allowed = allowedGameDays(competition)
  const today =
    gameDayProblem(competition, localDay(now)) === 'beforeStart'
      ? midnight(`${allowed.min}T12:00:00`)
      : gameDayProblem(competition, localDay(now)) === 'afterEnd'
        ? midnight(`${allowed.max}T12:00:00`)
        : now
  const firstUpcoming = days.find((entry) => entry.day.getTime() >= today.getTime()) ?? days.at(-1)
  const [chosenDay, setChosenDay] = useState<string>()
  const day =
    days.find((entry) => localDay(entry.day) === chosenDay)?.day ?? firstUpcoming?.day ?? today
  const ofDay = live.filter(
    (match) => match.scheduledAt && localDay(midnight(match.scheduledAt)) === localDay(day),
  )
  const tray = live.filter(
    (match) => !match.scheduledAt && match.status === 'scheduled' && !championship.played(match),
  )

  function place(placement: Placement): void {
    const match = matches.find((row) => row.id === placement.matchId)
    if (!match) return
    void planGames({
      competitionId: competition.id,
      plans: [
        {
          matchId: match.id,
          after: {
            ...planOf(match),
            scheduledAt: placement.at,
            courtId: placement.courtId,
            postponed: null,
          },
        },
      ],
    })
  }

  function editable(match: Match): boolean {
    return manages && matchEdits(competition, match, championship.played(match)).has('schedule')
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2" data-testid="schedule-toolbar">
        <ViewMenu
          value={shown}
          onValueChange={setShown}
          options={views}
          about="schedule.view"
          testId="schedule-view"
        />
        <ConflictsSummaryButton
          conflicts={conflicts}
          onOpen={() => {
            conflictsSheet.open()
          }}
        />
        {manages && competition.referees.length > 0 ? (
          <Button
            size="sm"
            variant="secondary"
            className="ml-auto"
            data-testid="schedule-referees"
            onClick={() => {
              setReferees(true)
            }}
          >
            <UserCheck aria-hidden="true" className="size-4" />
            <FormattedMessage id="schedule.referees" />
          </Button>
        ) : null}
        {manages && tray.length > 0 ? (
          <Button
            size="sm"
            className={competition.referees.length > 0 ? undefined : 'ml-auto'}
            data-testid="schedule-auto"
            onClick={() => {
              setAuto(true)
            }}
          >
            <Wand2 aria-hidden="true" className="size-4" />
            <FormattedMessage id="schedule.auto.open" />
          </Button>
        ) : null}
      </div>

      {shown === 'courts' ? (
        <>
          <nav
            aria-label={intl.formatMessage({ id: 'schedule.days' })}
            className="scroll-strip flex gap-1.5 overflow-x-auto pb-1"
          >
            {days.map((entry) => (
              <button
                key={localDay(entry.day)}
                type="button"
                aria-pressed={localDay(entry.day) === localDay(day)}
                className={chipClass(localDay(entry.day) === localDay(day))}
                onClick={() => {
                  setChosenDay(localDay(entry.day))
                }}
              >
                <CalendarClock aria-hidden="true" className="size-4" />
                {format.shortDay(entry.day.toISOString())}
                <span className="text-xs opacity-70">
                  <FormattedMessage id="schedule.day.count" values={{ count: entry.count }} />
                </span>
              </button>
            ))}
            <StripArrows />
          </nav>
          <ScheduleGantt
            day={day}
            games={ofDay}
            courts={courts}
            teams={teams}
            clashes={clashes}
            minutes={competition.matchMinutes}
            editable={editable}
            tray={manages ? tray : []}
            onOpen={(match) => {
              /* On the calendar a tap schedules, as a drag does. */
              if (editable(match)) gameSheets.schedule(match)
              else
                void navigate({
                  to: '/app/campeonatos/$competitionId/jogos/$matchId',
                  params: { competitionId: competition.id, matchId: match.id },
                })
            }}
            onPlace={place}
          />
        </>
      ) : (
        <ol
          className="grid grid-cols-1 gap-2 lg:grid-cols-2 2xl:grid-cols-3"
          data-testid="schedule-list"
        >
          {[...live]
            .sort((a, b) => (a.scheduledAt ?? '~').localeCompare(b.scheduledAt ?? '~'))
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
        </ol>
      )}

      {conflictsSheet.sheet}
      {manages ? (
        <>
          {gameSheets.sheets}
          <RefereeSheet open={referees} onOpenChange={setReferees} championship={championship} />
          <AutoScheduleSheet
            open={auto}
            onOpenChange={setAuto}
            championship={championship}
            courts={courts}
            waiting={tray}
          />
        </>
      ) : null}
    </div>
  )
}
