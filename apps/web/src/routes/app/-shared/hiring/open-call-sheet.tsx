import {
  CompetitionId,
  SessionId,
  TeamId,
  type CallKind,
  type CallRole,
  type EntryRule,
  type GroupId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useMemo, useState, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextArea } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { openCall, prototypeEnabled, useGroupCompetitions, useGroupOpenSessions } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { identityShown } from '@/lib/unfinished'
import { sessionWhen } from '../session-panel'
import { competitionTeamName } from '@/lib/team-label'

/*
 * From lightest to strictest. The goalkeeper page keeps the same list
 * (`goleiro/-index/hiring.tsx`): change both together.
 */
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
/* Identity is offered only where the area is shown: nobody can be verified elsewhere. */
const policyKeys: readonly PolicyKey[] = identityShown
  ? ['open', 'phone', 'reliable', 'identity']
  : ['open', 'phone', 'reliable']

/** Where sign-in is real, the phone signal is an account. */
const policyLabel: Record<PolicyKey, MessageKey> = {
  open: 'discover.open.policy.open',
  phone: prototypeEnabled ? 'discover.open.policy.phone' : 'discover.open.policy.account',
  reliable: prototypeEnabled
    ? 'discover.open.policy.reliable'
    : 'discover.open.policy.reliable.account',
  identity: 'discover.open.policy.identity',
}

/** Integer centavos. */
const payOptions = [0, 2000, 3000, 4000, 5000, 6000]

/** Opened from a pelada or a championship's game rather than Descobrir: the sheet asks only the rest. */
export type CallPreset =
  | { kind: 'session'; sessionId: SessionId; role: CallRole }
  | {
      kind: 'competitionTeam'
      competitionId: CompetitionId
      /** The first is chosen. */
      teamIds: readonly TeamId[]
      role: CallRole
    }

export function OpenCallSheet({
  groupId,
  now,
  preset,
  onClose,
}: {
  groupId: GroupId
  now: string
  preset?: CallPreset | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  const formId = useId()
  const format = useFormat()
  const allSessions = useGroupOpenSessions(groupId)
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

  const [kind, setKind] = useState<CallKind>(preset?.kind ?? 'session')
  const [sessionId, setSessionId] = useState<string>(
    preset?.kind === 'session' ? preset.sessionId : (sessions[0]?.id ?? ''),
  )
  const [competitionId, setCompetitionId] = useState<string>(
    preset?.kind === 'competitionTeam' ? preset.competitionId : (competitions[0]?.id ?? ''),
  )
  const competition = competitions.find((row) => row.id === competitionId)
  const [teamId, setTeamId] = useState<string>(
    preset?.kind === 'competitionTeam'
      ? (preset.teamIds[0] ?? '')
      : (competition?.teams[0]?.id ?? ''),
  )
  const teamChoices =
    preset?.kind === 'competitionTeam'
      ? (competition?.teams ?? []).filter((team) => preset.teamIds.includes(team.id))
      : (competition?.teams ?? [])
  const [role, setRole] = useState<CallRole>(preset?.role ?? 'outfield')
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
      help={intl.formatMessage({ id: 'discover.open.description' })}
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
        {preset === undefined && kinds.length > 1 ? (
          <Segmented
            label={intl.formatMessage({ id: 'discover.open.kind' })}
            showLabel
            required
            value={kind}
            onValueChange={setKind}
            options={kinds}
          />
        ) : null}

        {preset !== undefined ? null : kind === 'session' ? (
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

        {kind === 'competitionTeam' && teamChoices.length > 0 ? (
          <Combobox
            label={intl.formatMessage({ id: 'discover.open.team' })}
            required
            value={teamId}
            options={teamChoices.map((team) => ({
              value: team.id,
              label: competition === undefined ? '' : competitionTeamName(intl, competition, team),
            }))}
            onValueChange={setTeamId}
          />
        ) : null}

        {kind === 'competitionEntry' ? null : (
          <Segmented
            label={intl.formatMessage({ id: 'discover.open.role' })}
            showLabel
            required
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
          required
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
            required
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
          required
          value={policy}
          options={policyKeys.map((key) => ({
            value: key,
            label: intl.formatMessage({ id: policyLabel[key] }),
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
