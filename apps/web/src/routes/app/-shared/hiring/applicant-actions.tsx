import { agreedPrice, awaiting, spotsLeft, type OpenCall, type PlayerId } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { decideApplication, inviteToCall } from '@/lib/data'
import { cn } from '@/lib/cn'

/** The organizer's answer to one person on one call, or where it stands. */
export function ApplicantActions({
  call,
  playerId,
  stacked = false,
}: {
  call: OpenCall
  playerId: PlayerId
  /** One above the other, for a narrow column. */
  stacked?: boolean
}) {
  const [pending, setPending] = useState<'accepted' | 'declined' | null>(null)
  const application = call.applications.find((row) => row.playerId === playerId)
  if (!application) return null
  const turn = awaiting(application)
  if (turn === 'player') {
    return (
      <Badge tone="neutral">
        <FormattedMessage id="discover.invited.waiting" />
      </Badge>
    )
  }
  if (turn === null) {
    return (
      <Badge tone={application.status === 'accepted' ? 'positive' : 'neutral'}>
        <FormattedMessage
          id={
            application.status === 'accepted'
              ? 'discover.status.accepted'
              : application.status === 'withdrawn'
                ? 'hire.status.withdrawn'
                : 'discover.status.declined'
          }
        />
      </Badge>
    )
  }
  /* For a call that pays, the price on screen goes along: the server refuses it if it changed. */
  const shownPrice =
    call.kind === 'session' && application.status === 'pending'
      ? agreedPrice(call, {
          asks: call.applications.find((row) => row.playerId === playerId)?.asks,
        })
      : undefined
  function decide(decision: 'accepted' | 'declined') {
    setPending(decision)
    void decideApplication({
      callId: call.id,
      playerId,
      decision,
      ...(shownPrice === undefined ? {} : { price: shownPrice }),
    }).finally(() => {
      setPending(null)
    })
  }
  return (
    <div className={cn('flex shrink-0 gap-2', stacked && 'flex-col-reverse')}>
      <Button
        variant="ghost"
        size="sm"
        pending={pending === 'declined'}
        disabled={pending !== null}
        data-testid={`decline-${playerId}`}
        onClick={() => {
          decide('declined')
        }}
      >
        <FormattedMessage id="discover.decline" />
      </Button>
      <Button
        size="sm"
        pending={pending === 'accepted'}
        disabled={pending !== null || spotsLeft(call) === 0}
        data-testid={`accept-${playerId}`}
        onClick={() => {
          decide('accepted')
        }}
      >
        <FormattedMessage id="discover.accept" />
      </Button>
    </div>
  )
}

/** Ask someone who said they are free to fill one of the organizer's calls. */
export function InviteButton({
  call,
  playerId,
  label,
}: {
  call: OpenCall
  playerId: PlayerId
  /** What the call is, so several buttons side by side say which is which. */
  label: string
}) {
  const [pending, setPending] = useState(false)
  return (
    <Button
      variant="secondary"
      size="sm"
      pending={pending}
      className="h-auto max-w-full py-1.5 text-left whitespace-normal"
      data-testid={`invite-${call.id}-${playerId}`}
      onClick={() => {
        setPending(true)
        void inviteToCall({ callId: call.id, playerId }).finally(() => {
          setPending(false)
        })
      }}
    >
      <FormattedMessage id="discover.invite.to" values={{ call: label }} />
    </Button>
  )
}
