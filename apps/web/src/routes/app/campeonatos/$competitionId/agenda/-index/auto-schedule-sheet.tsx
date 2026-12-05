import { autoSchedule, planOf, slotsOf, type Court, type Match } from '@repo/domain'
import { useMemo, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { planGames } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { useFormat } from '@/lib/format'
import { fromLocal, localDay } from '@/lib/local-time'
import { dot, space, versus } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function AutoScheduleSheet(props: ComponentProps<typeof AutoScheduleSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <AutoScheduleSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * Fill a day with games that have no date: pick which, the day, the hours and
 * the courts; see where each lands; apply it as one change and one undo.
 * What does not fit stays in the tray.
 */
function AutoScheduleSheetContent({
  open,
  onOpenChange,
  championship,
  courts,
  waiting,
  day,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  championship: Championship
  courts: readonly Court[]
  /** Games without a date, in round order. */
  waiting: readonly Match[]
  day: Date
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const format = useFormat()
  const { competition, teams, matches } = championship
  const rounds = [
    ...new Set(
      waiting.flatMap((match) =>
        match.context.kind === 'competition' ? [match.context.round] : [],
      ),
    ),
  ]
  const [round, setRound] = useState<string>('all')
  const [date, setDate] = useState(() => localDay(day))
  const [from, setFrom] = useState('19:00')
  const [to, setTo] = useState('23:00')
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () => new Set(courts.map((court) => court.id)),
  )
  const [saving, setSaving] = useState(false)

  const games = waiting.filter(
    (match) =>
      round === 'all' ||
      (match.context.kind === 'competition' && String(match.context.round) === round),
  )
  const placements = useMemo(() => {
    const start = fromLocal(date, from)
    const end = fromLocal(date, to)
    if (!start || !end) return []
    return autoSchedule({
      competition,
      games,
      taken: slotsOf(matches, competition.matchMinutes),
      windows: [{ day: date, from, to }],
      courts:
        courts.length === 0
          ? [null]
          : courts.filter((court) => chosen.has(court.id)).map((court) => court.id),
      toInstant: (localDate, time) => fromLocal(localDate, time) ?? start,
    })
  }, [competition, games, matches, date, from, to, courts, chosen])

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      title={intl.formatMessage({ id: 'schedule.auto.title' })}
      description={intl.formatMessage({ id: 'schedule.auto.description' })}
      footer={
        <Button
          fullWidth
          pending={saving}
          disabled={placements.length === 0}
          data-testid="auto-apply"
          onClick={() => {
            setSaving(true)
            void planGames({
              competitionId: competition.id,
              plans: placements.flatMap((placement) => {
                const match = games.find((row) => row.id === placement.matchId)
                return match
                  ? [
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
                  : []
              }),
              label: { id: 'change.games.scheduled', values: { count: placements.length } },
              announce: true,
            }).then((ok) => {
              setSaving(false)
              if (ok) onOpenChange(false)
            })
          }}
        >
          <FormattedMessage id="schedule.auto.apply" values={{ count: placements.length }} />
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Combobox
            label={intl.formatMessage({ id: 'schedule.auto.which' })}
            required
            value={round}
            onValueChange={setRound}
            options={[
              {
                value: 'all',
                label: intl.formatMessage(
                  { id: 'schedule.auto.allWaiting' },
                  { count: waiting.length },
                ),
              },
              ...rounds.map((value) => ({
                value: String(value),
                label: intl.formatMessage({ id: 'competition.round' }, { round: value }),
              })),
            ]}
          />
          <TextField
            type="date"
            label={intl.formatMessage({ id: 'game.day' })}
            required
            value={date}
            onChange={(event) => {
              setDate(event.target.value)
            }}
          />
          <TextField
            type="time"
            label={intl.formatMessage({ id: 'schedule.auto.from' })}
            required
            value={from}
            onChange={(event) => {
              setFrom(event.target.value)
            }}
          />
          <TextField
            type="time"
            label={intl.formatMessage({ id: 'schedule.auto.to' })}
            required
            value={to}
            onChange={(event) => {
              setTo(event.target.value)
            }}
          />
        </div>
        {courts.length > 1 ? (
          <fieldset className="flex flex-col">
            <legend className="text-sm font-semibold">
              <FormattedMessage id="schedule.auto.courts" />
            </legend>
            {courts.map((court) => (
              <Switch
                key={court.id}
                label={court.name}
                checked={chosen.has(court.id)}
                onCheckedChange={(checked) => {
                  const next = new Set(chosen)
                  if (checked) next.add(court.id)
                  else next.delete(court.id)
                  setChosen(next)
                }}
              />
            ))}
          </fieldset>
        ) : null}

        <section aria-live="polite" className="flex flex-col gap-2">
          <h3 className="font-semibold">
            <FormattedMessage
              id="schedule.auto.preview"
              values={{ placed: placements.length, total: games.length }}
            />
          </h3>
          <ol
            className="flex flex-col divide-y divide-border rounded-2xl border border-border"
            data-testid="auto-preview"
          >
            {placements.map((placement) => {
              const match = games.find((row) => row.id === placement.matchId)
              if (!match) return null
              return (
                <li
                  key={placement.matchId}
                  className="flex min-h-11 items-center gap-2 px-3 text-sm"
                >
                  <span className="w-14 font-semibold tabular-nums">
                    {format.time(placement.scheduledAt)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {[
                      teamNameById(teamName, teams, match.homeTeamId),
                      versus,
                      teamNameById(teamName, teams, match.awayTeamId),
                    ].join(space)}
                  </span>
                  {placement.courtId ? (
                    <span className="text-text-muted">
                      {dot}
                      {courts.find((court) => court.id === placement.courtId)?.name}
                    </span>
                  ) : null}
                </li>
              )
            })}
          </ol>
          {placements.length < games.length ? (
            <p className="text-sm text-text-muted">
              <FormattedMessage
                id="schedule.auto.left"
                values={{ count: games.length - placements.length }}
              />
            </p>
          ) : null}
        </section>
      </div>
    </Sheet>
  )
}
