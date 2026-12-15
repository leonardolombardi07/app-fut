import {
  displayName,
  isGuest,
  isMinorOn,
  peopleQueryMin,
  type GroupId,
  type MemberRole,
  type Player,
} from '@repo/domain'
import { useDeferredValue, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import {
  coreSubject,
  offerPlayer,
  useGroupInvitations,
  useIdErased,
  useInvitees,
  usePeopleSearch,
  usePlayers,
  useToday,
  withdrawGroupInvitation,
  type FoundPerson,
} from '@/lib/data'
import { prototypeEnabled } from '@/lib/data/prototype'
import { useFormat } from '@/lib/format'
import { PlayerAvatar } from '../player-avatar'
import { ClaimLink } from './claim-link'

/**
 * "Send Fabio his profile" (design note, 1.1): to someone with no account, the
 * claim link; to someone in the app, an invitation naming this Player, which
 * they read a summary of and accept or refuse. Nothing changes until they do.
 */
export function OfferSheet({
  groupId,
  player,
  role,
  open,
  onOpenChange,
}: {
  groupId: GroupId
  player: Player
  /** The record's role in the group, which a link keeps: the invitation says so. */
  role: MemberRole
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'link.offer.title' }, { name: displayName(player) })}
      description={intl.formatMessage({ id: 'link.offer.description' })}
      testId="link-offer"
    >
      <WhileOpen open={open}>
        <OfferBody groupId={groupId} player={player} role={role} />
      </WhileOpen>
    </Sheet>
  )
}

function OfferBody({
  groupId,
  player,
  role,
}: {
  groupId: GroupId
  player: Player
  role: MemberRole
}) {
  const intl = useIntl()
  const format = useFormat()
  const today = useToday()
  const idErased = useIdErased(groupId, player.id)
  const [query, setQuery] = useState('')
  const settled = useDeferredValue(query)
  const search = usePeopleSearch(groupId, settled)
  const found = search.people.filter((person) => person.account === 'claimed')
  /* As the add-person search says it: a code typed wrong, the hour's budget, nobody by that code. */
  const empty = search.slip
    ? 'create.player.existing.slip'
    : search.limited
      ? search.openAt === undefined
        ? 'create.player.existing.limited'
        : 'create.player.existing.limitedUntil'
      : search.byCode
        ? 'create.player.existing.noCode'
        : 'link.offer.empty'
  const until = search.openAt === undefined ? undefined : format.retryTime(search.openAt)
  const searched = settled.trim().length >= peopleQueryMin
  const waiting = useGroupInvitations(groupId).filter(
    (invitation) => invitation.linkPlayerId === player.id,
  )
  const players = usePlayers([coreSubject(groupId)])
  const invitees = useInvitees(groupId)
  const [sending, setSending] = useState<string>()

  async function send(person: FoundPerson): Promise<void> {
    setSending(person.playerId)
    await offerPlayer({
      groupId,
      personId: person.playerId,
      linkPlayerId: player.id,
      role,
      code: person.code,
    })
    setSending(undefined)
  }

  return (
    <div className="flex flex-col gap-5">
      {waiting.length === 0 ? null : (
        <section className="flex flex-col gap-1" data-testid="link-offer-waiting">
          <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="link.offer.waiting" />
          </h3>
          <ul className="flex flex-col">
            {waiting.map((invitation) => {
              /* Someone found by their code may have no Player here: the core names their card. */
              const person =
                players.get(invitation.playerId) ??
                invitees.get(invitation.personId ?? invitation.playerId)
              return (
                <li key={invitation.id} className="flex min-h-12 items-center gap-3">
                  {person === undefined ? null : (
                    <PlayerAvatar player={person} size="sm" zoomable={false} />
                  )}
                  <span className="min-w-0 flex-1 truncate">
                    {person === undefined ? null : displayName(person)}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    data-testid={`link-offer-withdraw-${invitation.id}`}
                    onClick={() => {
                      void withdrawGroupInvitation({ invitationId: invitation.id })
                    }}
                  >
                    <FormattedMessage id="link.offer.withdraw" />
                  </Button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-2" data-testid="link-offer-account">
        <h3 className="font-semibold">
          <FormattedMessage id="link.offer.account" />
        </h3>
        <TextField
          type="search"
          label={intl.formatMessage({ id: 'link.offer.search' })}
          help={intl.formatMessage({ id: 'link.offer.search.help' })}
          placeholder={intl.formatMessage({ id: 'link.offer.search.placeholder' })}
          value={query}
          autoComplete="off"
          enterKeyHint="search"
          data-testid="link-offer-search"
          onChange={(event) => {
            setQuery(event.target.value)
          }}
        />
        {!searched ? null : found.length === 0 ? (
          <p role="status" className="text-sm text-text-muted" data-testid="link-offer-empty">
            <FormattedMessage id={empty} values={{ time: until }} />
          </p>
        ) : (
          <ul
            className="flex flex-col"
            aria-label={intl.formatMessage({ id: 'link.offer.results' })}
          >
            {found.map((person) => (
              <li key={person.playerId} className="flex min-h-14 items-center gap-3">
                <PlayerAvatar player={person} size="sm" zoomable={false} />
                <span className="min-w-0 flex-1 truncate font-semibold">{displayName(person)}</span>
                {person.block === undefined ? (
                  <Button
                    size="sm"
                    pending={sending === person.playerId}
                    disabled={sending !== undefined}
                    data-testid={`link-offer-send-${person.playerId}`}
                    onClick={() => {
                      void send(person)
                    }}
                  >
                    <FormattedMessage id="link.offer.send" />
                    <span className="sr-only">{displayName(person)}</span>
                  </Button>
                ) : (
                  <Badge tone={person.block === 'pending' ? 'neutral' : 'warning'}>
                    <FormattedMessage id={`create.player.existing.${person.block}`} />
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {/* Real API only: the prototype has no accounts to claim with; never an erased person's id. */}
      {!prototypeEnabled && isGuest(player) && !isMinorOn(player, today) && !idErased ? (
        <section className="flex flex-col gap-2" data-testid="link-offer-claim">
          <h3 className="font-semibold">
            <FormattedMessage id="link.offer.noAccount" />
          </h3>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="link.offer.noAccount.help" />
          </p>
          <ClaimLink player={player} />
        </section>
      ) : null}
    </div>
  )
}
