import {
  GroupId,
  RefereeId,
  displayName,
  registrationOpen,
  settingsOf,
  shortRosters,
  teamRoster,
  type CompetitionSettings,
  type PlayerId,
} from '@repo/domain'
import { Link, useNavigate } from '@tanstack/react-router'
import { Plus, Trash2, UserPlus } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextArea, TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import {
  changeSettings,
  coreSubject,
  createSeries,
  cupSubject,
  issueRuling,
  newId,
  useGroupCompetitions,
  useMemberships,
  useNow,
  usePlayers,
  useSeriesList,
} from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { useFormat } from '@/lib/format'
import { fromLocal, localDay, localTime } from '@/lib/local-time'
import { colon } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { Section } from '../../../../-shared/screen'
import { TeamMark } from '../team-mark'
import { Availability } from './availability'
import { Card, type SectionProps } from './rules-card'

/** Discipline, registration, availability, referees and the league: every change applies at once. */
export function RulesTab({ championship }: { championship: Championship }) {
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
    <div className="flex flex-col gap-8">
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
      <Referees championship={championship} settings={settings} save={save} />
      <Availability championship={championship} settings={settings} save={save} />
      <SeriesLink championship={championship} />
    </div>
  )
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
  const players = usePlayers([
    cupSubject(championship.competition.id),
    ...(championship.competition.groupId === undefined
      ? []
      : [coreSubject(championship.competition.groupId)]),
  ])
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
          media: <TeamMark team={row} zoomable={false} />,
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
          className="grid grid-cols-1 items-end gap-3 @xl:grid-cols-3"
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
                media: <TeamMark team={team} zoomable={false} />,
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
  const competitions = useGroupCompetitions(competition.groupId)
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
