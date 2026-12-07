import {
  BlackoutId,
  ClockTime,
  GroupId,
  RefereeId,
  displayName,
  registrationOpen,
  settingsOf,
  shortRosters,
  teamRoster,
  type CompetitionSettings,
  type PlayerId,
  type TeamId,
} from '@repo/domain'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Plus, Trash2, UserPlus } from 'lucide-react'
import { useState, type ReactNode, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import { TextArea, TextField } from '@/components/ui/field'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import {
  changeSettings,
  createSeries,
  issueRuling,
  newId,
  setCompetitionAddress,
  useCompetitions,
  useMemberships,
  useNow,
  usePlayers,
  useSeriesList,
} from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { useFormat } from '@/lib/format'
import { fromLocal, localDay, localTime } from '@/lib/local-time'
import { colon, space } from '@/lib/punctuation'
import { AddressSetting } from '../../../-shared/address-setting'
import { NotFound } from '../../../-shared/not-found'
import { Section } from '../../../-shared/screen'
import { useCourts } from '../-shared/championship-hub'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { TeamMark } from '../-shared/team-mark'
import { Dates } from './-index/dates'
import { pageHead } from '@/lib/head'
import { teamNameById, useTeamName } from '@/lib/team-label'

export const Route = createFileRoute('/app/campeonatos/$competitionId/regras/')({
  head: () => pageHead({ title: 'meta.competition.rules.title' }),
  component: RulesScreen,
})

function RulesScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="rules">
      {(championship, manages) => (manages ? <Rules championship={championship} /> : <NotFound />)}
    </ChampionshipScreen>
  )
}

/** Time zones of Brazil, south to north-west. */
const timeZones = [
  'America/Sao_Paulo',
  'America/Bahia',
  'America/Fortaleza',
  'America/Recife',
  'America/Belem',
  'America/Noronha',
  'America/Cuiaba',
  'America/Campo_Grande',
  'America/Manaus',
  'America/Porto_Velho',
  'America/Boa_Vista',
  'America/Rio_Branco',
] as const

/**
 * The championship's rules apart from its format: timing, discipline,
 * registration, when courts and teams are free, and referees. Every change
 * applies at once, like every management edit.
 */
function Rules({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const { competition } = championship
  const settings = settingsOf(competition)
  const stepper = {
    decreaseLabel: intl.formatMessage({ id: 'rules.less' }),
    increaseLabel: intl.formatMessage({ id: 'rules.more' }),
  }

  function save(after: CompetitionSettings): void {
    void changeSettings({
      competitionId: competition.id,
      before: settings,
      after,
    })
  }

  return (
    <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-8">
        <Section title={intl.formatMessage({ id: 'address.competition.title' })}>
          <Card>
            <AddressSetting
              kind="competition"
              ownerId={competition.id}
              slug={competition.slug}
              edit="any"
              onSave={(slug) => setCompetitionAddress({ competitionId: competition.id, slug })}
            />
          </Card>
        </Section>
        <Section title={intl.formatMessage({ id: 'rules.timing' })}>
          <Card>
            <Dates championship={championship} />
            <Stepper
              label={intl.formatMessage({ id: 'championship.new.minutes' })}
              required
              decreaseLabel={intl.formatMessage({ id: 'championship.new.minutes.less' })}
              increaseLabel={intl.formatMessage({ id: 'championship.new.minutes.more' })}
              min={5}
              max={180}
              step={5}
              value={settings.matchMinutes}
              testId="rules-minutes"
              onValueChange={(matchMinutes) => {
                save({ ...settings, matchMinutes })
              }}
            />
            <Stepper
              label={intl.formatMessage({ id: 'championship.new.rest' })}
              required
              {...stepper}
              min={0}
              max={600}
              step={15}
              value={settings.restMinutes}
              onValueChange={(restMinutes) => {
                save({ ...settings, restMinutes })
              }}
            />
            <Combobox
              label={intl.formatMessage({ id: 'rules.timeZone' })}
              required
              help={intl.formatMessage({ id: 'rules.timeZone.hint' })}
              value={settings.timeZone}
              options={timeZones.map((zone) => ({
                value: zone,
                label: zone.replace('America/', '').replace('_', ' '),
              }))}
              onValueChange={(timeZone) => {
                save({ ...settings, timeZone })
              }}
            />
          </Card>
        </Section>

        <Section title={intl.formatMessage({ id: 'rules.discipline' })}>
          <Card>
            <Stepper
              label={intl.formatMessage({ id: 'rules.discipline.yellows' })}
              required
              {...stepper}
              min={0}
              max={10}
              value={settings.discipline.yellows}
              testId="rules-yellows"
              onValueChange={(yellows) => {
                save({ ...settings, discipline: { ...settings.discipline, yellows } })
              }}
            />
            <Stepper
              label={intl.formatMessage({ id: 'rules.discipline.yellowGames' })}
              required
              {...stepper}
              min={1}
              max={10}
              value={settings.discipline.yellowGames}
              onValueChange={(yellowGames) => {
                save({
                  ...settings,
                  discipline: { ...settings.discipline, yellowGames },
                })
              }}
            />
            <Stepper
              label={intl.formatMessage({ id: 'rules.discipline.redGames' })}
              required
              {...stepper}
              min={1}
              max={10}
              value={settings.discipline.redGames}
              onValueChange={(redGames) => {
                save({
                  ...settings,
                  discipline: { ...settings.discipline, redGames },
                })
              }}
            />
          </Card>
        </Section>

        <Registration championship={championship} settings={settings} save={save} />
        <SeriesLink championship={championship} />
      </div>

      <div className="flex min-w-0 flex-col gap-8">
        <Availability championship={championship} settings={settings} save={save} />
        <Referees championship={championship} settings={settings} save={save} />
      </div>
    </div>
  )
}

function Card({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 rounded-2xl border border-border p-4">{children}</div>
}

type SectionProps = {
  championship: Championship
  settings: CompetitionSettings
  save: (after: CompetitionSettings) => void
}

function Registration({ championship, settings, save }: SectionProps) {
  const teamName = useTeamName()
  const intl = useIntl()
  const format = useFormat()
  const at = useNow()
  const { competition } = championship
  const { registration } = settings
  const [late, setLate] = useState(false)
  const closesAt = registration.closesAt === null ? undefined : new Date(registration.closesAt)
  const short = shortRosters(competition)
  const stepper = {
    decreaseLabel: intl.formatMessage({ id: 'rules.less' }),
    increaseLabel: intl.formatMessage({ id: 'rules.more' }),
  }

  function limit(key: 'maxPlayers' | 'minPlayers', on: boolean, value: number): void {
    save({
      ...settings,
      registration: { ...registration, [key]: on ? value : null },
    })
  }

  return (
    <Section title={intl.formatMessage({ id: 'rules.registration' })}>
      <Card>
        <Switch
          label={intl.formatMessage({ id: 'rules.registration.closes' })}
          {...(closesAt
            ? {}
            : { description: intl.formatMessage({ id: 'rules.registration.noDeadline' }) })}
          checked={closesAt !== undefined}
          onCheckedChange={(on) => {
            const end = new Date()
            end.setDate(end.getDate() + 7)
            save({
              ...settings,
              registration: {
                ...registration,
                closesAt: on ? (fromLocal(localDay(end), '23:59') ?? null) : null,
              },
            })
          }}
        />
        {closesAt ? (
          <div className="@container">
            <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
              <TextField
                type="date"
                label={intl.formatMessage({ id: 'game.day' })}
                required
                value={localDay(closesAt)}
                data-testid="rules-closes-day"
                onChange={(event) => {
                  const at = fromLocal(event.target.value, localTime(closesAt))
                  if (at)
                    save({
                      ...settings,
                      registration: { ...registration, closesAt: at },
                    })
                }}
              />
              <TextField
                type="time"
                label={intl.formatMessage({ id: 'game.time' })}
                required
                value={localTime(closesAt)}
                onChange={(event) => {
                  const at = fromLocal(localDay(closesAt), event.target.value)
                  if (at)
                    save({
                      ...settings,
                      registration: { ...registration, closesAt: at },
                    })
                }}
              />
            </div>
          </div>
        ) : null}
        {!registrationOpen(competition, at) && closesAt ? (
          <p role="status" className="text-sm">
            <FormattedMessage
              id="rules.registration.closed"
              values={{ date: format.day(closesAt.toISOString()) }}
            />
          </p>
        ) : null}
        {(['maxPlayers', 'minPlayers'] as const).map((key) => (
          <div key={key} className="flex flex-col">
            <Switch
              label={intl.formatMessage({
                id: key === 'maxPlayers' ? 'rules.registration.max' : 'rules.registration.min',
              })}
              checked={registration[key] !== null}
              onCheckedChange={(on) => {
                limit(key, on, key === 'maxPlayers' ? 15 : competition.playersPerTeam)
              }}
            />
            {registration[key] === null ? null : (
              <Stepper
                label={intl.formatMessage({ id: 'rules.registration.limit' })}
                required
                {...stepper}
                min={1}
                max={60}
                value={registration[key]}
                onValueChange={(value) => {
                  limit(key, true, value)
                }}
              />
            )}
          </div>
        ))}
        {short.length > 0 ? (
          <p role="status" className="text-sm font-semibold text-warning">
            <FormattedMessage
              id="rules.registration.short"
              values={{
                teams: intl.formatList(
                  short.map((id) => teamNameById(teamName, championship.teams, id)),
                ),
              }}
            />
          </p>
        ) : null}
        {closesAt ? (
          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            data-testid="rules-late-entry"
            onClick={() => {
              setLate(true)
            }}
          >
            <UserPlus aria-hidden="true" className="size-4" />
            <FormattedMessage id="rules.registration.late" />
          </Button>
        ) : null}
      </Card>
      <LateEntrySheet
        championship={championship}
        open={late}
        onClose={() => {
          setLate(false)
        }}
      />
    </Section>
  )
}

/** One player let in after registration closed: a ruling with its reason. */
function LateEntrySheet({
  championship,
  open,
  onClose,
}: {
  championship: Championship
  open: boolean
  onClose: () => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={intl.formatMessage({ id: 'rules.registration.late.title' })}
      help={intl.formatMessage({ id: 'rules.registration.late.description' })}
    >
      {open ? <LateEntryForm championship={championship} onDone={onClose} /> : null}
    </Sheet>
  )
}

function LateEntryForm({
  championship,
  onDone,
}: {
  championship: Championship
  onDone: () => void
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const formId = useId()
  const players = usePlayers()
  const { competition } = championship
  const members = useMemberships(competition.groupId ?? GroupId.parse('none'))
  const rostered = new Set(competition.teams.flatMap(teamRoster))
  const candidates = members
    .map((row) => row.playerId)
    .filter((id) => !rostered.has(id))
    .flatMap((id) => {
      const player = players.get(id)
      return player ? [{ id, name: displayName(player) }] : []
    })
    .sort((a, b) => a.name.localeCompare(b.name))
  const [playerId, setPlayerId] = useState<PlayerId | undefined>(candidates[0]?.id)
  const [teamId, setTeamId] = useState(competition.teams[0]?.id)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const ready = playerId !== undefined && teamId !== undefined && reason.trim() !== ''
  return (
    <form
      noValidate
      id={formId}
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!ready) return
        setSaving(true)
        void issueRuling({
          competitionId: competition.id,
          reason: reason.trim(),
          body: { kind: 'lateEntry', teamId, playerId },
        }).then((ok) => {
          setSaving(false)
          if (ok) onDone()
        })
      }}
    >
      <Combobox
        label={intl.formatMessage({ id: 'rules.registration.late.who' })}
        required
        value={playerId}
        data-testid="late-player"
        options={candidates.map((row) => ({ value: row.id, label: row.name }))}
        onValueChange={setPlayerId}
      />
      <Combobox
        label={intl.formatMessage({ id: 'rules.registration.late.team' })}
        required
        value={teamId}
        data-testid="late-team"
        options={competition.teams.map((row) => ({
          value: row.id,
          label: teamName(row),
          media: <TeamMark team={row} />,
        }))}
        onValueChange={setTeamId}
      />
      <TextArea
        label={intl.formatMessage({ id: 'ruling.reason' })}
        required
        value={reason}
        maxLength={280}
        data-testid="late-reason"
        onChange={(event) => {
          setReason(event.target.value)
        }}
      />
      <SheetFooter>
        <Button
          type="submit"
          form={formId}
          pending={saving}
          disabled={!ready}
          data-testid="late-confirm"
        >
          <FormattedMessage id="ruling.confirm" />
        </Button>
      </SheetFooter>
    </form>
  )
}

/** A period typed as two local day-and-times. */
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

function Availability({ championship, settings, save }: SectionProps) {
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
    media: <TeamMark team={team} />,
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
          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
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

function Referees({ championship, settings, save }: SectionProps) {
  const teamName = useTeamName()
  const intl = useIntl()
  const [name, setName] = useState('')
  const [teamId, setTeamId] = useState('')
  const games = new Map<string, number>()
  for (const match of championship.matches) {
    const id = match.context.kind === 'competition' ? match.context.refereeId : undefined
    if (id && match.status !== 'discarded') games.set(id, (games.get(id) ?? 0) + 1)
  }
  return (
    <Section title={intl.formatMessage({ id: 'rules.referees' })}>
      <Card>
        <ul className="flex flex-col gap-1 text-sm" data-testid="referees">
          {settings.referees.length === 0 ? (
            <li className="text-text-muted">
              <FormattedMessage id="rules.referees.none" />
            </li>
          ) : null}
          {settings.referees.map((referee) => (
            <li key={referee.id} className="flex min-h-11 items-center gap-2">
              <span className="flex flex-1 flex-col">
                <span className="font-semibold">
                  <FormattedMessage
                    id="rules.referee.row"
                    values={{
                      name: referee.name,
                      team:
                        referee.teamId === null || !championship.teams.has(referee.teamId)
                          ? 'none'
                          : teamNameById(teamName, championship.teams, referee.teamId),
                    }}
                  />
                </span>
                <span className="text-text-muted">
                  <FormattedMessage
                    id="rules.referee.games"
                    values={{ count: games.get(referee.id) ?? 0 }}
                  />
                </span>
              </span>
              <IconButton
                label={intl.formatMessage({ id: 'rules.remove' }, { what: referee.name })}
                onClick={() => {
                  save({
                    ...settings,
                    referees: settings.referees.filter((row) => row.id !== referee.id),
                  })
                }}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </IconButton>
            </li>
          ))}
        </ul>
        <form
          noValidate
          className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (name.trim() === '') return
            const team = championship.competition.teams.find((row) => row.id === teamId)
            save({
              ...settings,
              referees: [
                ...settings.referees,
                { id: RefereeId.parse(newId()), name: name.trim(), teamId: team?.id ?? null },
              ],
            })
            setName('')
          }}
        >
          <TextField
            label={intl.formatMessage({ id: 'rules.referee.name' })}
            required
            value={name}
            maxLength={60}
            data-testid="referee-name"
            onChange={(event) => {
              setName(event.target.value)
            }}
          />
          <Combobox
            label={intl.formatMessage({ id: 'rules.referee.team' })}
            value={teamId}
            options={[
              { value: '', label: intl.formatMessage({ id: 'rules.referee.noTeam' }) },
              ...championship.competition.teams.map((team) => ({
                value: team.id,
                label: teamName(team),
                media: <TeamMark team={team} />,
              })),
            ]}
            onValueChange={setTeamId}
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={name.trim() === ''}
            data-testid="referee-add"
          >
            <Plus aria-hidden="true" className="size-4" />
            <FormattedMessage id="rules.referee.add" />
          </Button>
        </form>
      </Card>
    </Section>
  )
}

/** The league of divisions this championship is part of, or making one. */
function SeriesLink({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const { competition } = championship
  const seriesList = useSeriesList()
  const [creating, setCreating] = useState(false)
  const series = seriesList.find((row) => row.id === competition.series?.seriesId)
  return (
    <Section title={intl.formatMessage({ id: 'rules.series' })}>
      <Card>
        {series && competition.series ? (
          <>
            <p className="text-sm">
              <FormattedMessage
                id="rules.series.in"
                values={{
                  division: competition.series.division,
                  name: series.name,
                  season: competition.series.season,
                }}
              />
            </p>
            <Link
              to="/app/ligas/$seriesId"
              params={{ seriesId: series.id }}
              className="self-start font-semibold underline"
              data-testid="series-open"
            >
              <FormattedMessage id="rules.series.open" />
            </Link>
          </>
        ) : (
          <>
            <p className="text-sm text-text-muted">
              <FormattedMessage id="rules.series.none" />
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              data-testid="series-create"
              onClick={() => {
                setCreating(true)
              }}
            >
              <FormattedMessage id="rules.series.create" />
            </Button>
          </>
        )}
      </Card>
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={creating}
        onOpenChange={setCreating}
        title={intl.formatMessage({ id: 'series.create.title' })}
        help={intl.formatMessage({ id: 'series.create.description' })}
      >
        {creating ? (
          <CreateSeries
            championship={championship}
            onDone={() => {
              setCreating(false)
            }}
          />
        ) : null}
      </Sheet>
    </Section>
  )
}

function CreateSeries({
  championship,
  onDone,
}: {
  championship: Championship
  onDone: () => void
}) {
  const intl = useIntl()
  const formId = useId()
  const navigate = useNavigate()
  const { competition } = championship
  const competitions = useCompetitions()
  const others = competitions.filter(
    (row) =>
      row.id !== competition.id && row.groupId === competition.groupId && row.series === undefined,
  )
  const [name, setName] = useState(competition.name)
  const [movement, setMovement] = useState(1)
  const [divisions, setDivisions] = useState([competition.id])
  const [saving, setSaving] = useState(false)
  const left = others.filter((row) => !divisions.includes(row.id))
  return (
    <form
      noValidate
      id={formId}
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        setSaving(true)
        void createSeries({ name: name.trim(), movement, divisions }).then((seriesId) => {
          setSaving(false)
          if (seriesId) {
            onDone()
            void navigate({ to: '/app/ligas/$seriesId', params: { seriesId } })
          }
        })
      }}
    >
      <TextField
        label={intl.formatMessage({ id: 'series.create.name' })}
        required
        value={name}
        maxLength={60}
        data-testid="series-name"
        onChange={(event) => {
          setName(event.target.value)
        }}
      />
      <Stepper
        label={intl.formatMessage({ id: 'series.create.movement' })}
        required
        decreaseLabel={intl.formatMessage({ id: 'rules.less' })}
        increaseLabel={intl.formatMessage({ id: 'rules.more' })}
        min={0}
        max={8}
        value={movement}
        onValueChange={setMovement}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">
          <FormattedMessage id="series.create.divisions" />
        </legend>
        {divisions.map((id, index) => (
          <div key={id} className="flex min-h-11 items-center gap-2">
            <span className="flex-1">
              <FormattedMessage id="series.create.division" values={{ division: index + 1 }} />
              {colon}
              {competitions.find((row) => row.id === id)?.name}
            </span>
            {index > 0 ? (
              <IconButton
                label={intl.formatMessage({ id: 'series.create.remove' }, { division: index + 1 })}
                onClick={() => {
                  setDivisions(divisions.filter((other) => other !== id))
                }}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </IconButton>
            ) : null}
          </div>
        ))}
        {left.length > 0 ? (
          <Combobox
            label={intl.formatMessage({ id: 'series.create.add' })}
            value={undefined}
            placeholder={intl.formatMessage({ id: 'series.create.pick' })}
            data-testid="series-add-division"
            options={left.map((row) => ({ value: row.id, label: row.name }))}
            onValueChange={(id) => {
              setDivisions([...divisions, id])
            }}
          />
        ) : null}
      </fieldset>
      <SheetFooter>
        <Button
          type="submit"
          form={formId}
          pending={saving}
          disabled={name.trim().length < 2}
          data-testid="series-submit"
        >
          <FormattedMessage id="series.create.submit" />
        </Button>
      </SheetFooter>
    </form>
  )
}
