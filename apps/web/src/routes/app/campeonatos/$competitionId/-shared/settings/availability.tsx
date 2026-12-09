import { BlackoutId, ClockTime, type TeamId } from '@repo/domain'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { newId } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { fromLocal, localDay, localTime } from '@/lib/local-time'
import { space } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { Section } from '../../../../-shared/screen'
import { useCourts } from '../championship-hub'
import { TeamMark } from '../team-mark'
import { Card, type SectionProps } from './rules-card'

function usePeriod() {
  const start = new Date()
  start.setDate(start.getDate() + 1)
  const [fromDay, setFromDay] = useState(localDay(start))
  const [fromTime, setFromTime] = useState('19:00')
  const [toDay, setToDay] = useState(localDay(start))
  const [toTime, setToTime] = useState('23:00')
  const from = fromLocal(fromDay, fromTime)
  const to = fromLocal(toDay, toTime)
  return {
    from,
    to,
    valid: from !== undefined && to !== undefined && from < to,
    fields: { fromDay, setFromDay, fromTime, setFromTime, toDay, setToDay, toTime, setToTime },
  }
}

function PeriodFields({ period }: { period: ReturnType<typeof usePeriod> }) {
  const intl = useIntl()
  const { fields } = period
  return (
    /* Native date and time boxes do not fit side by side on a phone: they pair up once there is room. */
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
        <TextField
          type="date"
          label={intl.formatMessage({ id: 'rules.period.from' })}
          required
          value={fields.fromDay}
          onChange={(event) => {
            fields.setFromDay(event.target.value)
          }}
        />
        <TextField
          type="time"
          label={intl.formatMessage({ id: 'game.time' })}
          required
          value={fields.fromTime}
          onChange={(event) => {
            fields.setFromTime(event.target.value)
          }}
        />
        <TextField
          type="date"
          label={intl.formatMessage({ id: 'rules.period.to' })}
          required
          value={fields.toDay}
          onChange={(event) => {
            fields.setToDay(event.target.value)
          }}
        />
        <TextField
          type="time"
          label={intl.formatMessage({ id: 'game.time' })}
          required
          value={fields.toTime}
          onChange={(event) => {
            fields.setToTime(event.target.value)
          }}
        />
        {period.valid ? null : (
          <p role="alert" className="text-sm text-danger @sm:col-span-2">
            <FormattedMessage id="rules.period.invalid" />
          </p>
        )}
      </div>
    </div>
  )
}

export function Availability({ championship, settings, save }: SectionProps) {
  const intl = useIntl()
  const format = useFormat()
  const courts = useCourts(championship.competition)
  const { availability } = settings
  const blackout = usePeriod()
  const absence = usePeriod()
  const [courtId, setCourtId] = useState('')
  const [reason, setReason] = useState('')
  const [absentTeam, setAbsentTeam] = useState(championship.competition.teams[0]?.id)
  const [hoursTeam, setHoursTeam] = useState(championship.competition.teams[0]?.id)
  const [earliest, setEarliest] = useState('19:00')
  const [latest, setLatest] = useState('22:00')
  const teamName = useTeamName()
  function teamOf(id: TeamId): string {
    return teamNameById(teamName, championship.teams, id)
  }
  function when(at: string): string {
    return `${format.shortDay(at)}${space}${localTime(new Date(at))}`
  }
  function remove(what: string) {
    return intl.formatMessage({ id: 'rules.remove' }, { what })
  }
  const teamOptions = championship.competition.teams.map((team) => ({
    value: team.id,
    label: teamName(team),
    media: <TeamMark team={team} zoomable={false} />,
  }))

  return (
    <Section
      title={intl.formatMessage({ id: 'rules.availability' })}
      help={intl.formatMessage({ id: 'rules.availability.hint' })}
    >
      <Card>
        <h3 className="font-semibold">
          <FormattedMessage id="rules.blackouts" />
        </h3>
        <ul className="flex flex-col gap-1 text-sm" data-testid="blackouts">
          {availability.blackouts.length === 0 ? (
            <li className="text-text-muted">
              <FormattedMessage id="rules.none" />
            </li>
          ) : null}
          {availability.blackouts.map((row) => {
            const text = intl.formatMessage(
              { id: 'rules.blackout.row' },
              {
                court:
                  courts.find((court) => court.id === row.courtId)?.name ??
                  intl.formatMessage({ id: 'rules.blackout.all' }),
                from: when(row.from),
                to: when(row.to),
              },
            )
            return (
              <li key={row.id} className="flex min-h-11 items-center gap-2">
                <span className="flex-1">
                  {text}
                  {row.reason ? (
                    <span className="text-text-muted">
                      {space}
                      <FormattedMessage
                        id="rules.blackout.reasonShown"
                        values={{ reason: row.reason }}
                      />
                    </span>
                  ) : null}
                </span>
                <IconButton
                  label={remove(text)}
                  onClick={() => {
                    save({
                      ...settings,
                      availability: {
                        ...availability,
                        blackouts: availability.blackouts.filter((other) => other.id !== row.id),
                      },
                    })
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </IconButton>
              </li>
            )
          })}
        </ul>
        <details>
          <summary
            className="min-h-11 cursor-pointer py-2 font-semibold"
            data-testid="blackout-open"
          >
            <FormattedMessage id="rules.blackout.add" />
          </summary>
          <div className="flex flex-col gap-3 pt-2">
            <Combobox
              label={intl.formatMessage({ id: 'rules.blackout.court' })}
              required
              value={courtId}
              options={[
                { value: '', label: intl.formatMessage({ id: 'rules.blackout.all' }) },
                ...courts.map((court) => ({ value: court.id, label: court.name })),
              ]}
              onValueChange={setCourtId}
            />
            <PeriodFields period={blackout} />
            <TextField
              label={intl.formatMessage({ id: 'rules.blackout.reason' })}
              value={reason}
              maxLength={80}
              onChange={(event) => {
                setReason(event.target.value)
              }}
            />
            <Button
              variant="secondary"
              className="self-start"
              disabled={!blackout.valid}
              data-testid="blackout-add"
              onClick={() => {
                if (!blackout.from || !blackout.to) return
                const court = courts.find((row) => row.id === courtId)
                save({
                  ...settings,
                  availability: {
                    ...availability,
                    blackouts: [
                      ...availability.blackouts,
                      {
                        id: BlackoutId.parse(newId()),
                        courtId: court?.id ?? null,
                        from: blackout.from,
                        to: blackout.to,
                        reason: reason.trim() === '' ? null : reason.trim(),
                      },
                    ],
                  },
                })
                setReason('')
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              <FormattedMessage id="rules.add" />
            </Button>
          </div>
        </details>
      </Card>

      <Card>
        <h3 className="font-semibold">
          <FormattedMessage id="rules.absences" />
        </h3>
        <ul className="flex flex-col gap-1 text-sm">
          {availability.absences.length === 0 ? (
            <li className="text-text-muted">
              <FormattedMessage id="rules.none" />
            </li>
          ) : null}
          {availability.absences.map((row) => {
            const text = intl.formatMessage(
              { id: 'rules.absence.row' },
              { team: teamOf(row.teamId), from: when(row.from), to: when(row.to) },
            )
            return (
              <li key={row.id} className="flex min-h-11 items-center gap-2">
                <TeamMark team={championship.teams.get(row.teamId)} />
                <span className="flex-1">{text}</span>
                <IconButton
                  label={remove(text)}
                  onClick={() => {
                    save({
                      ...settings,
                      availability: {
                        ...availability,
                        absences: availability.absences.filter((other) => other.id !== row.id),
                      },
                    })
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </IconButton>
              </li>
            )
          })}
        </ul>
        <details>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">
            <FormattedMessage id="rules.absence.add" />
          </summary>
          <div className="flex flex-col gap-3 pt-2">
            <Combobox
              label={intl.formatMessage({ id: 'rules.team' })}
              required
              value={absentTeam}
              options={teamOptions}
              onValueChange={setAbsentTeam}
            />
            <PeriodFields period={absence} />
            <Button
              variant="secondary"
              className="self-start"
              disabled={!absence.valid || absentTeam === undefined}
              onClick={() => {
                if (!absence.from || !absence.to || !absentTeam) return
                save({
                  ...settings,
                  availability: {
                    ...availability,
                    absences: [
                      ...availability.absences,
                      {
                        id: BlackoutId.parse(newId()),
                        teamId: absentTeam,
                        from: absence.from,
                        to: absence.to,
                      },
                    ],
                  },
                })
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              <FormattedMessage id="rules.add" />
            </Button>
          </div>
        </details>
      </Card>

      <Card>
        <h3 className="font-semibold">
          <FormattedMessage id="rules.hours" />
        </h3>
        <ul className="flex flex-col gap-1 text-sm" data-testid="team-hours">
          {availability.hours.length === 0 ? (
            <li className="text-text-muted">
              <FormattedMessage id="rules.none" />
            </li>
          ) : null}
          {availability.hours.map((row) => {
            const text = intl.formatMessage(
              { id: 'rules.hours.row' },
              { team: teamOf(row.teamId), earliest: row.earliest, latest: row.latest },
            )
            return (
              <li key={row.teamId} className="flex min-h-11 items-center gap-2">
                <TeamMark team={championship.teams.get(row.teamId)} />
                <span className="flex-1">{text}</span>
                <IconButton
                  label={remove(text)}
                  onClick={() => {
                    save({
                      ...settings,
                      availability: {
                        ...availability,
                        hours: availability.hours.filter((other) => other.teamId !== row.teamId),
                      },
                    })
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </IconButton>
              </li>
            )
          })}
        </ul>
        <details>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">
            <FormattedMessage id="rules.hours.add" />
          </summary>
          <div className="grid grid-cols-1 gap-3 pt-2 @xl:grid-cols-3">
            <Combobox
              label={intl.formatMessage({ id: 'rules.team' })}
              required
              value={hoursTeam}
              options={teamOptions}
              onValueChange={setHoursTeam}
            />
            <TextField
              type="time"
              label={intl.formatMessage({ id: 'rules.hours.earliest' })}
              required
              value={earliest}
              onChange={(event) => {
                setEarliest(event.target.value)
              }}
            />
            <TextField
              type="time"
              label={intl.formatMessage({ id: 'rules.hours.latest' })}
              required
              value={latest}
              onChange={(event) => {
                setLatest(event.target.value)
              }}
            />
            <Button
              variant="secondary"
              className="self-start"
              disabled={
                hoursTeam === undefined ||
                !ClockTime.safeParse(earliest).success ||
                !ClockTime.safeParse(latest).success ||
                earliest > latest
              }
              onClick={() => {
                if (!hoursTeam) return
                save({
                  ...settings,
                  availability: {
                    ...availability,
                    hours: [
                      ...availability.hours.filter((row) => row.teamId !== hoursTeam),
                      { teamId: hoursTeam, earliest, latest },
                    ],
                  },
                })
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              <FormattedMessage id="rules.add" />
            </Button>
          </div>
        </details>
      </Card>
    </Section>
  )
}
