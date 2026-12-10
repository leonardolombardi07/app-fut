import {
  awaiting,
  leafRules,
  spotsLeft,
  takesPrice,
  type EntryDecision,
  type LeafRule,
  type OpenCall,
  type PlayerId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { answerInvitation, applyToCall, prototypeEnabled } from '@/lib/data'
import { MyApplication, OfferAnswer } from '../../-shared/hiring/offer-answer'
import { asksHiddenIdentity, shownPolicy } from '../../-shared/shown-policy'
import { cn } from '@/lib/cn'
import { useFormat, type Format } from '@/lib/format'
import { identityShown } from '@/lib/unfinished'

/** A rule as a fact someone has, not a step to take: it is read next to a tick. */
function requirementLabel(intl: IntlShape, format: Format, rule: LeafRule): string {
  switch (rule.kind) {
    case 'open':
      return intl.formatMessage({ id: 'discover.requires.open' })
    case 'signal':
      /* Where sign-in is real, the phone signal is an account. */
      return intl.formatMessage({
        id:
          rule.signal === 'phone' && !prototypeEnabled
            ? 'discover.rule.account'
            : rule.signal === 'identity' && !identityShown
              ? 'discover.rule.identity.hidden'
              : `discover.rule.${rule.signal}`,
      })
    case 'minGames':
      return intl.formatMessage({ id: 'discover.rule.minGames' }, { games: rule.games })
    case 'minReliability':
      return intl.formatMessage(
        { id: 'discover.rule.minReliability' },
        { percent: format.percent(rule.percent) },
      )
    case 'noDebt':
      return intl.formatMessage({ id: 'discover.rule.noDebt' })
  }
}

/** Organizers see it without ticks. */
export function Requirements({
  call,
  decision,
  compact = false,
}: {
  call: OpenCall
  /** `undefined` for the call's own organizers. */
  decision: EntryDecision | 'minor' | undefined
  compact?: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const rules = leafRules(shownPolicy(call.policy)).filter((rule) => rule.kind !== 'open')
  const unmet = new Set(
    decision !== undefined && decision !== 'minor' && !decision.allowed
      ? decision.unmet.map((rule) => JSON.stringify(rule))
      : [],
  )
  const ticked = decision !== undefined && decision !== 'minor'
  /* Its organizers learn that nobody can meet it, and that closing it is the way out. */
  const stuck =
    decision === undefined && call.status === 'open' && asksHiddenIdentity(call.policy) ? (
      <p className="text-sm text-text-muted" data-testid={`call-identity-hidden-${call.id}`}>
        <FormattedMessage id="discover.rule.identity.hidden.organizer" />
      </p>
    ) : null
  if (rules.length === 0) {
    return (
      <p className="text-sm text-text-muted">
        <FormattedMessage id="discover.requires.open" />
      </p>
    )
  }
  return (
    <>
      <ul
        aria-label={intl.formatMessage({ id: 'discover.requires' })}
        className={cn(compact ? 'flex flex-wrap gap-1.5' : 'flex flex-col gap-2')}
      >
        {rules.map((rule) => {
          const key = JSON.stringify(rule)
          const failed = unmet.has(key)
          return (
            <li
              key={key}
              className={cn(
                'flex items-center gap-1.5 text-sm',
                compact && 'rounded-full border border-border px-2.5 py-1',
                compact && failed && 'border-danger',
              )}
            >
              {ticked ? (
                failed ? (
                  <X aria-hidden="true" className="size-4 shrink-0 text-danger" />
                ) : (
                  <Check aria-hidden="true" className="size-4 shrink-0 text-positive" />
                )
              ) : null}
              <span>{requirementLabel(intl, format, rule)}</span>
              {ticked ? (
                <span className="sr-only">
                  <FormattedMessage id={failed ? 'discover.unmet' : 'discover.met'} />
                </span>
              ) : null}
            </li>
          )
        })}
      </ul>
      {stuck}
    </>
  )
}

export function CallAction({
  call,
  viewerId,
  decision,
  left: told,
  onOpen,
  place,
}: {
  call: OpenCall
  viewerId: PlayerId
  decision: EntryDecision | 'minor'
  /** Places not yet taken, when the call came without the others' answers (a feed page). */
  left?: number
  /** On a card, a call for teams opens its details, where the team is named. */
  onOpen?: () => void
  place: 'card' | 'panel'
}) {
  /* A request taken back leaves the viewer free to ask again. */
  const mine = call.applications.find(
    (row) => row.playerId === viewerId && row.status !== 'withdrawn',
  )
  const left = told ?? spotsLeft(call)
  const hires = call.kind === 'session' && takesPrice(call) ? call : undefined

  if (decision === 'minor') {
    return (
      <p className="text-sm text-text-muted">
        <FormattedMessage id="discover.minor" />
      </p>
    )
  }
  if (mine !== undefined && awaiting(mine) === 'player' && hires !== undefined) {
    return <OfferAnswer call={hires} invited disabled={left === 0} />
  }
  if (mine !== undefined && awaiting(mine) === 'player' && call.kind !== 'competitionEntry') {
    return <InvitationAnswer callId={call.id} disabled={left === 0} />
  }
  if (mine !== undefined && hires !== undefined) {
    return <MyApplication call={hires} application={mine} />
  }
  if (mine !== undefined) {
    return (
      <p role="status" className="font-semibold" data-testid={`call-status-${call.id}`}>
        <FormattedMessage
          id={
            mine.status === 'accepted'
              ? 'discover.accepted'
              : mine.status === 'declined'
                ? 'discover.declined'
                : call.kind === 'competitionEntry'
                  ? 'discover.applied.team'
                  : 'discover.applied'
          }
        />
      </p>
    )
  }
  if (!decision.allowed) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface-muted p-3 text-sm sm:flex-row sm:items-center">
        <p className="flex-1">
          <FormattedMessage id="discover.blocked" />
        </p>
        <Link
          to="/app/perfil"
          className={cn(buttonClass({ variant: 'secondary', size: 'sm' }), 'relative z-10')}
        >
          <FormattedMessage id="discover.blocked.fix" />
        </Link>
      </div>
    )
  }
  if (left === 0) {
    return (
      <p className="text-sm text-text-muted">
        <FormattedMessage id="discover.filled" />
      </p>
    )
  }
  if (call.kind === 'competitionEntry') {
    return place === 'panel' ? (
      <TeamEntryForm callId={call.id} />
    ) : (
      <Button fullWidth className="relative z-10" data-testid={`apply-${call.id}`} onClick={onOpen}>
        <FormattedMessage id="discover.apply.team" />
      </Button>
    )
  }
  if (hires !== undefined) return <OfferAnswer call={hires} invited={false} />
  return <ApplyButton callId={call.id} />
}

function ApplyButton({ callId }: { callId: string }) {
  const [pending, setPending] = useState(false)
  return (
    <Button
      fullWidth
      pending={pending}
      className="relative z-10"
      data-testid={`apply-${callId}`}
      onClick={() => {
        setPending(true)
        void applyToCall({ callId }).finally(() => {
          setPending(false)
        })
      }}
    >
      <FormattedMessage id="discover.apply" />
    </Button>
  )
}

function InvitationAnswer({ callId, disabled }: { callId: string; disabled: boolean }) {
  const [pending, setPending] = useState<'yes' | 'no' | null>(null)
  function answer(accept: boolean) {
    setPending(accept ? 'yes' : 'no')
    void answerInvitation({ callId, accept }).finally(() => {
      setPending(null)
    })
  }
  return (
    <div className="relative z-10 flex flex-col gap-2">
      <p className="text-sm font-semibold">
        <FormattedMessage id="discover.invited.you" />
      </p>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          className="flex-1"
          pending={pending === 'no'}
          disabled={pending !== null}
          data-testid={`invitation-decline-${callId}`}
          onClick={() => {
            answer(false)
          }}
        >
          <FormattedMessage id="discover.invited.decline" />
        </Button>
        <Button
          className="flex-1"
          pending={pending === 'yes'}
          disabled={disabled || pending !== null}
          data-testid={`invitation-accept-${callId}`}
          onClick={() => {
            answer(true)
          }}
        >
          <FormattedMessage id="discover.invited.accept" />
        </Button>
      </div>
    </div>
  )
}

/** Accepting makes it a team of the championship. */
function TeamEntryForm({ callId }: { callId: string }) {
  const intl = useIntl()
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const trimmed = name.trim()
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (trimmed === '') return
        setPending(true)
        void applyToCall({ callId, teamName: trimmed }).finally(() => {
          setPending(false)
        })
      }}
    >
      <TextField
        label={intl.formatMessage({ id: 'discover.team.name' })}
        help={intl.formatMessage({ id: 'discover.team.hint' })}
        value={name}
        maxLength={24}
        required
        data-testid="team-name"
        onChange={(event) => {
          setName(event.target.value)
        }}
      />
      <Button type="submit" pending={pending} disabled={trimmed === ''} data-testid="apply-team">
        <FormattedMessage id="discover.apply.team" />
      </Button>
    </form>
  )
}
