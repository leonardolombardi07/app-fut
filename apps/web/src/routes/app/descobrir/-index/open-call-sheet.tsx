import {
  CompetitionId,
  SessionId,
  TeamId,
  type CallKind,
  type CallRole,
  type EntryRule,
  type GroupId,
} from '@repo/domain'
import { useMemo, useState, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextArea } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { openCall, useGroupCompetitions, useSessions } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { sessionWhen } from '../../-shared/session-panel'

/* What a call can ask of people outside the group, from lightest to strictest. */
const policies = {
  open: { kind: 'open' },
  phone: { kind: 'signal', signal: 'phone' },
  reliable: {
    kind: 'all',
    rules: [
      { kind: 'signal', signal: 'phone' },
      { kind: 'minReliability', percent: 85 },
    ],
  },
  identity: { kind: 'signal', signal: 'identity' },
} as const satisfies Record<string, EntryRule>
type PolicyKey = keyof typeof policies
const policyKeys = ['open', 'phone', 'reliable', 'identity'] as const satisfies PolicyKey[]

/** Whole reais a group may offer a hired goalkeeper, as integer centavos. */
const payOptions = [0, 2000, 3000, 4000, 5000, 6000]

/**
 * The organizer asks the network: a player for a session, a player for one
 * of the group's championship teams, or teams for a championship.
 */
export function OpenCallSheet({
  groupId,
  now,
  onClose,
}: {
  groupId: GroupId
  now: string
  onClose: () => void
}) {
  const intl = useIntl()
  const formId = useId()
  const format = useFormat()
  const allSessions = useSessions(groupId)
  const allCompetitions = useGroupCompetitions(groupId)
  const sessions = useMemo(
    () =>
      allSessions
        .filter((session) => session.status === 'scheduled' && session.startsAt > now)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [allSessions, now],
  )
  const competitions = useMemo(
    () => allCompetitions.filter((competition) => competition.status === 'running'),
    [allCompetitions],
  )

  const [kind, setKind] = useState<CallKind>('session')
  const [sessionId, setSessionId] = useState(sessions[0]?.id ?? '')
  const [competitionId, setCompetitionId] = useState(competitions[0]?.id ?? '')
  const competition = competitions.find((row) => row.id === competitionId)
  const [teamId, setTeamId] = useState(competition?.teams[0]?.id ?? '')
  const [role, setRole] = useState<CallRole>('outfield')
  const [spots, setSpots] = useState(1)
  const [pays, setPays] = useState(0)
  const [policy, setPolicy] = useState<PolicyKey>('phone')
  const [note, setNote] = useState('')
  const [pending, setPending] = useState(false)

  const kinds: { value: CallKind; label: string }[] = [
    { value: 'session', label: intl.formatMessage({ id: 'discover.open.kind.session' }) },
    ...(competitions.length === 0
      ? []
      : [
          {
            value: 'competitionTeam' as const,
            label: intl.formatMessage({ id: 'discover.open.kind.competitionTeam' }),
          },
          {
            value: 'competitionEntry' as const,
            label: intl.formatMessage({ id: 'discover.open.kind.competitionEntry' }),
          },
        ]),
  ]
  const ready =
    kind === 'session'
      ? sessionId !== ''
      : kind === 'competitionTeam'
        ? competitionId !== '' && teamId !== ''
        : competitionId !== ''

  function submit() {
    const trimmed = note.trim()
    const shared = {
      groupId,
      spots,
      policy: policies[policy],
      ...(trimmed === '' ? {} : { note: trimmed }),
    }
    const input =
      kind === 'session'
        ? {
            ...shared,
            kind,
            sessionId: SessionId.parse(sessionId),
            role,
            ...(role === 'goalkeeper' && pays > 0 ? { pays } : {}),
          }
        : kind === 'competitionTeam'
          ? {
              ...shared,
              kind,
              competitionId: CompetitionId.parse(competitionId),
              teamId: TeamId.parse(teamId),
              role,
            }
          : { ...shared, kind, competitionId: CompetitionId.parse(competitionId) }
    setPending(true)
    void openCall(input).then((done) => {
      setPending(false)
      if (done) onClose()
    })
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={intl.formatMessage({ id: 'discover.open.title' })}
      description={intl.formatMessage({ id: 'discover.open.description' })}
      footer={
        <Button
          type="submit"
          form={formId}
          pending={pending}
          disabled={!ready}
          data-testid="call-open"
        >
          <FormattedMessage id="discover.open.submit" />
        </Button>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-5 pb-4"
        data-testid="open-call-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (ready) submit()
        }}
      >
        {kinds.length > 1 ? (
          <Segmented
            label={intl.formatMessage({ id: 'discover.open.kind' })}
            value={kind}
            onValueChange={setKind}
            options={kinds}
          />
        ) : null}

        {kind === 'session' ? (
          sessions.length === 0 ? (
            <p className="text-sm text-text-muted">
              <FormattedMessage id="discover.open.none" />
            </p>
          ) : (
            <Combobox
              label={intl.formatMessage({ id: 'discover.open.session' })}
              required
              value={sessionId}
              options={sessions.map((session) => ({
                value: session.id,
                label: sessionWhen(intl, format, session),
              }))}
              onValueChange={setSessionId}
            />
          )
        ) : (
          <Combobox
            label={intl.formatMessage({ id: 'discover.open.competition' })}
            required
            value={competitionId}
            options={competitions.map((row) => ({ value: row.id, label: row.name }))}
            onValueChange={(next) => {
              setCompetitionId(next)
              setTeamId(competitions.find((row) => row.id === next)?.teams[0]?.id ?? '')
            }}
          />
        )}

        {kind === 'competitionTeam' && competition !== undefined ? (
          <Combobox
            label={intl.formatMessage({ id: 'discover.open.team' })}
            required
            value={teamId}
            options={competition.teams.map((team) => ({ value: team.id, label: team.name }))}
            onValueChange={setTeamId}
          />
        ) : null}

        {kind === 'competitionEntry' ? null : (
          <Segmented
            label={intl.formatMessage({ id: 'discover.open.role' })}
            value={role}
            onValueChange={setRole}
            options={[
              {
                value: 'outfield',
                label: intl.formatMessage({ id: 'discover.open.role.outfield' }),
              },
              {
                value: 'goalkeeper',
                label: intl.formatMessage({ id: 'discover.open.role.goalkeeper' }),
              },
            ]}
          />
        )}

        <Stepper
          label={intl.formatMessage({
            id: kind === 'competitionEntry' ? 'discover.open.teams' : 'discover.open.spots',
          })}
          decreaseLabel={intl.formatMessage({ id: 'discover.open.spots.less' })}
          increaseLabel={intl.formatMessage({ id: 'discover.open.spots.more' })}
          value={spots}
          onValueChange={setSpots}
          min={1}
          max={kind === 'competitionEntry' ? 8 : 6}
          testId="call-spots"
        />

        {kind === 'session' && role === 'goalkeeper' ? (
          <Combobox
            label={intl.formatMessage({ id: 'discover.open.pays' })}
            value={String(pays)}
            options={payOptions.map((amount) => ({
              value: String(amount),
              label:
                amount === 0
                  ? intl.formatMessage({ id: 'discover.open.pays.none' })
                  : format.money(amount),
            }))}
            onValueChange={(value) => {
              setPays(Number(value))
            }}
          />
        ) : null}

        <Combobox
          label={intl.formatMessage({ id: 'discover.open.policy' })}
          help={intl.formatMessage({ id: 'discover.open.policy.hint' })}
          value={policy}
          options={policyKeys.map((key) => ({
            value: key,
            label: intl.formatMessage({ id: `discover.open.policy.${key}` }),
          }))}
          onValueChange={setPolicy}
        />

        <TextArea
          label={intl.formatMessage({ id: 'discover.open.note' })}
          help={intl.formatMessage({ id: 'discover.open.note.hint' })}
          value={note}
          maxLength={280}
          onChange={(event) => {
            setNote(event.target.value)
          }}
        />
      </form>
    </Sheet>
  )
}
