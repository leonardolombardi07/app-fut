import {
  PostponeReason,
  allowedGameDays,
  clashesOf,
  courtTeamSize,
  gameDateProblem,
  gameDayProblem,
  planOf,
  slotsOf,
  type Court,
  type CourtId,
  type Match,
  type MatchPlan,
  type RefereeId,
} from '@repo/domain'
import { CalendarX2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Menu, MenuGroup, MenuItem } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { planGames } from '@/lib/data'
import { ClashText } from '@/lib/competition/clash-text'
import { type Championship } from '@/lib/competition/use-championship'
import { fromLocal, localDay, localTime } from '@/lib/local-time'
import { versus } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { FormatIcon } from '../../../-shared/places/format-icon'
import { useDatesText } from './dates-text'
import { GameDateFields, type GameDateDraft } from './game-date-fields'

type Draft = GameDateDraft & { courtId: CourtId | null; refereeId: RefereeId | null }

/**
 * A date set clears a postponement. Mount it only while open (`WhileOpen`), so
 * each opening starts from the game as it is.
 */
export function ScheduleSheet({
  open,
  onOpenChange,
  championship,
  match,
  courts,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  championship: Championship
  match: Match
  courts: readonly Court[]
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { competition } = championship
  const plan = planOf(match)
  const [draft, setDraft] = useState<Draft>(() => ({
    day: match.scheduledAt === undefined ? '' : localDay(new Date(match.scheduledAt)),
    time: match.scheduledAt === undefined ? '' : localTime(new Date(match.scheduledAt)),
    courtId: plan.courtId,
    refereeId: plan.refereeId,
  }))
  const [saving, setSaving] = useState(false)
  const [tried, setTried] = useState(false)
  const at = fromLocal(draft.day, draft.time)
  /* An undated game may still get its court or referee alone: both date fields empty is no error. */
  const blank = draft.day === '' && draft.time === ''
  const allowed = allowedGameDays(competition)
  const period = useDatesText(competition)
  const outside =
    at === undefined
      ? draft.day !== '' && gameDayProblem(competition, draft.day) !== undefined
      : gameDateProblem(competition, at) !== undefined
  const again = match.scheduledAt !== undefined || plan.postponed !== null
  const clashes =
    clashesOf(slotsOf(championship.matches, competition.matchMinutes), competition).get(match.id) ??
    []
  const dated = match.scheduledAt !== undefined
  const home = teamNameById(teamName, championship.teams, match.homeTeamId)
  const away = teamNameById(teamName, championship.teams, match.awayTeamId)
  const description = `${home} ${versus} ${away}`

  function send(after: Partial<MatchPlan>): void {
    setSaving(true)
    void planGames({
      competitionId: competition.id,
      plans: [{ matchId: match.id, after: { ...plan, ...after } }],
    }).then((saved) => {
      setSaving(false)
      if (saved) onOpenChange(false)
    })
  }

  function save(): void {
    setTried(true)
    if (outside || (at === undefined && !(blank && !dated))) return
    const unchanged =
      at === match.scheduledAt &&
      draft.courtId === plan.courtId &&
      draft.refereeId === plan.refereeId
    if (unchanged) {
      onOpenChange(false)
      return
    }
    send({
      courtId: draft.courtId,
      refereeId: draft.refereeId,
      ...(at === undefined ? {} : { scheduledAt: at, postponed: null }),
    })
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: again ? 'game.reschedule.title' : 'game.schedule.title' })}
      description={description}
      testId="game-schedule-sheet"
      footer={
        <Button fullWidth pending={saving} data-testid="game-schedule-save" onClick={save}>
          <FormattedMessage
            id={dated ? 'game.schedule.save' : again ? 'game.reschedule' : 'game.schedule'}
          />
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
          onChange={(next) => {
            setDraft({ ...draft, ...next })
          }}
          help={intl.formatMessage({ id: 'game.schedule.help' })}
          min={allowed.min}
          max={allowed.max}
          error={
            outside
              ? intl.formatMessage(
                  { id: 'championship.dates.dayOutside' },
                  { start: period.start, end: period.end },
                )
              : tried && at === undefined && !(blank && !dated)
                ? intl.formatMessage({ id: 'game.date.missing' })
                : undefined
          }
        />
        <div className="@container">
          <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
            <Combobox
              label={intl.formatMessage({ id: 'game.court' })}
              value={draft.courtId ?? ''}
              data-testid="game-court"
              options={[
                { value: '', label: intl.formatMessage({ id: 'game.court.none' }) },
                /* Each court with its format's icon, as every court picker shows it. */
                ...courts.map((court) => ({
                  value: court.id,
                  label: court.name,
                  media: <FormatIcon format={court.format} />,
                  detail: intl.formatMessage(
                    { id: 'places.court.option' },
                    {
                      format: intl.formatMessage({ id: `format.${court.format}` }),
                      size: courtTeamSize(court),
                    },
                  ),
                })),
              ]}
              onValueChange={(next) => {
                setDraft({ ...draft, courtId: courts.find((row) => row.id === next)?.id ?? null })
              }}
            />
            {competition.referees.length > 0 ? (
              <Combobox
                label={intl.formatMessage({ id: 'game.referee' })}
                value={draft.refereeId ?? ''}
                data-testid="game-referee"
                options={[
                  { value: '', label: intl.formatMessage({ id: 'game.referee.none' }) },
                  ...competition.referees.map((referee) => ({
                    value: referee.id,
                    label: referee.name,
                  })),
                ]}
                onValueChange={(next) => {
                  setDraft({
                    ...draft,
                    refereeId: competition.referees.find((row) => row.id === next)?.id ?? null,
                  })
                }}
              />
            ) : null}
          </div>
        </div>
        {plan.postponed !== null ? (
          <p role="status" className="flex items-center gap-2 text-sm font-semibold text-warning">
            <CalendarX2 aria-hidden="true" className="size-4" />
            <FormattedMessage id="game.postponed" values={{ reason: plan.postponed }} />
          </p>
        ) : null}
        {clashes.length > 0 ? (
          <ul
            className="flex flex-col gap-1 rounded-xl border border-danger p-3 text-sm"
            data-testid="game-clashes"
          >
            {clashes.map((clash, index) => (
              <li key={index}>
                <ClashText clash={clash} competition={competition} />
              </li>
            ))}
          </ul>
        ) : null}
        {/* Taking the date away for a reason: its own write, apart from the footer's. */}
        {dated || plan.postponed === null ? (
          <Menu
            align="start"
            trigger={
              <Button variant="ghost" size="sm" className="self-start" data-testid="game-postpone">
                <CalendarX2 aria-hidden="true" className="size-4" />
                <FormattedMessage id="game.postpone" />
              </Button>
            }
          >
            <MenuGroup heading={<FormattedMessage id="game.postpone.why" />}>
              {PostponeReason.options.map((reason) => (
                <MenuItem
                  key={reason}
                  testId={`postpone-${reason}`}
                  onSelect={() => {
                    send({ scheduledAt: null, postponed: reason })
                  }}
                >
                  <FormattedMessage id={`postpone.${reason}`} />
                </MenuItem>
              ))}
            </MenuGroup>
          </Menu>
        ) : null}
      </form>
    </Sheet>
  )
}
