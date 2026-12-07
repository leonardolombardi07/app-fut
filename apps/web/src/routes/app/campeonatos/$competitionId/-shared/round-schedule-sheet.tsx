import {
  LocalDateTime,
  PlayTime,
  allowedGameDays,
  dayEnd,
  gameDayProblem,
  gameTimeProblem,
  localClockOf,
  localDateTime,
  localDayOf,
  planOf,
  proposeSchedule,
  slotsOf,
  weekdayOf,
  type Court,
  type Match,
  type StageId,
} from '@repo/domain'
import { useMemo, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { type Championship } from '@/lib/competition/use-championship'
import { planGames } from '@/lib/data'
import { space, versus } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { LeftGames } from './auto-schedule-sheet'
import { useScheduleCourts } from './court-hours'
import { useDatesText } from './dates-text'
import { GameDateFields, type GameDateDraft } from './game-date-fields'
import { TeamMark } from './team-mark'

/** One round of one stage, as the games list names it. */
export type RoundRef = { stageId: StageId; round: number; title: string }

/** The games of a round that can still be given a date: not played, not discarded. */
export function openGamesOf(championship: Championship, round: RoundRef): Match[] {
  return championship.matches.filter(
    (match) =>
      match.context.kind === 'competition' &&
      match.context.stageId === round.stageId &&
      match.context.round === round.round &&
      match.status === 'scheduled' &&
      !championship.played(match),
  )
}

/** Drawn only while open or closing; each opening starts from the round as it is. */
export function RoundScheduleSheet(props: ComponentProps<typeof RoundScheduleSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <RoundScheduleSheetContent
        key={`${props.round.stageId}/${String(props.round.round)}`}
        {...props}
      />
    </WhileOpen>
  )
}

/**
 * A whole round on a new day and time (C16.15): the way back from "Adiar a
 * rodada". The organizer gives the day and the time of the first game; the
 * round's open games follow one after the other from then on, on the courts
 * in use, by the same rule as assisted scheduling (`proposeSchedule`, with
 * that day from that time as its only window). The sheet shows where each
 * game lands before anything is saved, and what does not fit that day keeps
 * no date. Applied as one change (`planMatches`); a game with a new date is
 * no longer postponed, and the postponement stays in the log.
 */
function RoundScheduleSheetContent({
  open,
  onOpenChange,
  championship,
  courts,
  round,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  championship: Championship
  courts: readonly Court[]
  round: RoundRef
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { competition, matches, teams } = championship
  const scheduleCourts = useScheduleCourts(competition)
  const period = useDatesText(competition)
  const allowed = allowedGameDays(competition)
  const [draft, setDraft] = useState<GameDateDraft>({ day: '', time: '' })
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const games = useMemo(() => openGamesOf(championship, round), [championship, round])

  /* The day and the time are read on the championship's clock, as its start and end are. */
  const typed = LocalDateTime.safeParse(`${draft.day}T${draft.time}`)
  const from = typed.success ? typed.data : undefined
  const outside =
    from === undefined
      ? draft.day !== '' && gameDayProblem(competition, draft.day) !== undefined
      : gameTimeProblem(competition, from) !== undefined

  const proposal = useMemo(() => {
    if (from === undefined || outside) return undefined
    const span = PlayTime.safeParse({
      weekday: weekdayOf(localDayOf(from)),
      from: localClockOf(from),
      to: dayEnd,
    })
    if (!span.success) return undefined
    const moving = new Set(games.map((match) => match.id))
    return proposeSchedule({
      competition,
      games,
      taken: slotsOf(
        matches.filter((match) => !moving.has(match.id)),
        competition.matchMinutes,
      ),
      courts: scheduleCourts(courts),
      times: [span.data],
      from,
      until: localDateTime(localDayOf(from), dayEnd),
      minutes: competition.matchMinutes,
      /* One round is one game a team: the day's limit is not what holds it. */
      perTeamPerDay: 6,
    })
  }, [from, outside, games, matches, competition, courts, scheduleCourts])

  const byId = new Map(games.map((match) => [match.id, match]))
  const placements = proposal?.placements ?? []

  function gameName(match: Match): string {
    return [
      teamNameById(teamName, teams, match.homeTeamId),
      versus,
      teamNameById(teamName, teams, match.awayTeamId),
    ].join(space)
  }

  function save(): void {
    setTried(true)
    if (proposal === undefined || placements.length === 0) return
    setSaving(true)
    const placed = placements.flatMap((placement) => {
      const match = byId.get(placement.matchId)
      return match === undefined
        ? []
        : [
            {
              matchId: match.id,
              after: {
                ...planOf(match),
                scheduledAt: placement.scheduledAt,
                courtId: placement.courtId,
                postponed: null,
              },
            },
          ]
    })
    /*
     * The round moves as one: a game that does not fit the new day does not
     * stay behind on the old one, where the games just placed did not work
     * around it. It goes without a date, as the list above the button says.
     */
    const undated = proposal.left.flatMap(({ match }) =>
      match.scheduledAt === undefined
        ? []
        : [{ matchId: match.id, after: { ...planOf(match), scheduledAt: null } }],
    )
    void planGames({
      competitionId: competition.id,
      plans: [...placed, ...undated],
    }).then((saved) => {
      setSaving(false)
      if (saved) onOpenChange(false)
    })
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'round.schedule.title' })}
      description={round.title}
      help={intl.formatMessage({ id: 'round.schedule.help' })}
      testId="round-schedule-sheet"
      footer={
        <Button
          fullWidth
          pending={saving}
          disabled={proposal !== undefined && placements.length === 0}
          data-testid="round-schedule-save"
          onClick={save}
        >
          <FormattedMessage id="round.schedule.apply" values={{ count: placements.length }} />
        </Button>
      }
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <GameDateFields
          value={draft}
          onChange={setDraft}
          min={allowed.min}
          max={allowed.max}
          error={
            outside
              ? intl.formatMessage(
                  { id: 'championship.dates.dayOutside' },
                  { start: period.start, end: period.end },
                )
              : tried && from === undefined
                ? intl.formatMessage({ id: 'game.date.missing' })
                : undefined
          }
        />
        {proposal === undefined ? null : (
          <section aria-live="polite" className="flex flex-col gap-3" data-testid="round-proposal">
            {placements.length > 0 ? (
              <ol className="flex flex-col divide-y divide-border rounded-2xl border border-border">
                {placements.map((placement) => {
                  const match = byId.get(placement.matchId)
                  if (match === undefined) return null
                  const court = courts.find((row) => row.id === placement.courtId)?.name
                  return (
                    <li
                      key={placement.matchId}
                      className="flex min-h-12 items-center gap-2 px-3 py-1 text-sm"
                    >
                      <span className="w-12 shrink-0 font-semibold tabular-nums">
                        {intl.formatTime(placement.scheduledAt, {
                          timeZone: competition.timeZone,
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <TeamMark team={teams.get(match.homeTeamId)} />
                          <TeamMark team={teams.get(match.awayTeamId)} />
                          <span className="truncate">{gameName(match)}</span>
                        </span>
                        {court === undefined ? null : (
                          <span className="truncate text-xs text-text-muted">{court}</span>
                        )}
                      </span>
                    </li>
                  )
                })}
              </ol>
            ) : null}
            <LeftGames left={proposal.left} end={period.end} />
          </section>
        )}
      </form>
    </Sheet>
  )
}
