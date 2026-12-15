import {
  displayName,
  fullName,
  peopleQueryMin,
  type Billing,
  type GroupId,
  type MemberRole,
} from '@repo/domain'
import { UserPlus } from 'lucide-react'
import { useDeferredValue, type Ref } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { useFormat } from '@/lib/format'
import {
  coreSubject,
  useGroupInvitations,
  useInvitees,
  usePeopleSearch,
  usePlayers,
  withdrawGroupInvitation,
  type FoundPerson,
} from '@/lib/data'
import { BillingField } from '../billing-field'
import { PlayerAvatar } from '../player-avatar'

function Known({ person }: { person: FoundPerson }) {
  const intl = useIntl()
  if (person.groups.length === 0) return <FormattedMessage id="create.player.existing.byCode" />
  return (
    <FormattedMessage
      id="create.player.existing.common"
      values={{ groups: intl.formatList(person.groups.map((group) => group.name)) }}
    />
  )
}

function Standing({ person }: { person: FoundPerson }) {
  if (person.block !== undefined) {
    return (
      <Badge tone={person.block === 'pending' ? 'neutral' : 'warning'}>
        <FormattedMessage id={`create.player.existing.${person.block}`} />
      </Badge>
    )
  }
  return (
    <Badge tone="neutral">
      <FormattedMessage id={`create.player.existing.account.${person.account}`} />
    </Badge>
  )
}

/**
 * A name finds people the organizer shares another group with; a code finds
 * the one person who handed it over. Each result shows only what recognises
 * them: face, name and the groups in common.
 */
export function FindExisting({
  groupId,
  query,
  onQueryChange,
  onPick,
  onCreateNew,
  searchRef,
}: {
  groupId: GroupId
  query: string
  /** For the host to put the cursor in the search as it opens. */
  searchRef?: Ref<HTMLInputElement>
  onQueryChange: (query: string) => void
  onPick: (person: FoundPerson) => void
  onCreateNew: (name: string) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const settled = useDeferredValue(query)
  const search = usePeopleSearch(groupId, settled)
  const found = search.people
  const typed = settled.trim()
  const searched = typed.length >= peopleQueryMin
  /* Why nobody shows: a code typed wrong, the hour's budget for codes, or nobody by that code or name. */
  const empty = search.slip
    ? 'create.player.existing.slip'
    : search.limited
      ? search.openAt === undefined
        ? 'create.player.existing.limited'
        : 'create.player.existing.limitedUntil'
      : search.byCode
        ? 'create.player.existing.noCode'
        : 'create.player.existing.empty'
  const until = search.openAt === undefined ? undefined : format.retryTime(search.openAt)
  return (
    <section
      className="flex flex-col gap-2 rounded-xl border border-border p-3"
      data-testid="person-existing"
    >
      <TextField
        ref={searchRef}
        type="search"
        label={intl.formatMessage({ id: 'create.player.existing' })}
        help={intl.formatMessage({ id: 'create.player.existing.help' })}
        placeholder={intl.formatMessage({ id: 'create.player.existing.placeholder' })}
        value={query}
        autoComplete="off"
        enterKeyHint="search"
        data-testid="person-existing-search"
        onChange={(event) => {
          onQueryChange(event.target.value)
        }}
      />
      {!searched ? null : found.length === 0 ? (
        <p role="status" className="text-sm text-text-muted" data-testid="person-existing-empty">
          <FormattedMessage id={empty} values={{ time: until }} />
        </p>
      ) : (
        <ul
          className="flex flex-col"
          aria-label={intl.formatMessage({ id: 'create.player.existing.results' })}
        >
          {found.map((person) => (
            <li key={person.personId}>
              <button
                type="button"
                disabled={person.block !== undefined}
                data-testid={`person-existing-${person.playerId}`}
                onClick={() => {
                  onPick(person)
                }}
                className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action disabled:cursor-not-allowed disabled:hover:bg-transparent"
              >
                <PlayerAvatar player={person} size="sm" zoomable={false} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{displayName(person)}</span>
                  <span className="block truncate text-sm text-text-muted">
                    <Known person={person} />
                  </span>
                </span>
                <Standing person={person} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {/* A code is nobody's name: only a name moves on to a new player. Digits mark a code. */}
      {searched && !/\d/.test(typed) && !found.some((person) => person.reach === 'code') ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          data-testid="person-existing-new"
          onClick={() => {
            onCreateNew(typed)
          }}
        >
          <UserPlus aria-hidden="true" className="size-4" />
          <FormattedMessage id="create.player.existing.new" values={{ name: typed }} />
        </Button>
      ) : null}
      <Waiting groupId={groupId} />
    </section>
  )
}

/**
 * The way back from an invitation is in sight. Who it waits on is their
 * Player here if they have one, else the card the core names (someone found
 * by their code may be in no group at all).
 */
function Waiting({ groupId }: { groupId: GroupId }) {
  const invitations = useGroupInvitations(groupId)
  const players = usePlayers([coreSubject(groupId)])
  const invitees = useInvitees(groupId)
  if (invitations.length === 0) return null
  return (
    <div className="flex flex-col gap-1 border-t border-border pt-2" data-testid="person-waiting">
      <h4 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="create.player.existing.waiting" />
      </h4>
      <ul className="flex flex-col">
        {invitations.map((invitation) => {
          const player =
            players.get(invitation.playerId) ??
            invitees.get(invitation.personId ?? invitation.playerId)
          if (!player) return null
          return (
            <li key={invitation.id} className="flex min-h-12 items-center gap-3 px-2">
              <PlayerAvatar player={player} size="sm" zoomable={false} />
              <span className="min-w-0 flex-1 truncate">{displayName(player)}</span>
              <Button
                variant="ghost"
                size="sm"
                data-testid={`person-waiting-cancel-${invitation.id}`}
                onClick={() => {
                  void withdrawGroupInvitation({ invitationId: invitation.id })
                }}
              >
                <FormattedMessage id="create.player.existing.withdraw" />
                <span className="sr-only">{displayName(player)}</span>
              </Button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Nothing of theirs is edited here, and no rating comes over from another group. */
export function PickedPerson({
  person,
  role,
  roles,
  roleError,
  onRoleChange,
  billing,
  onBillingChange,
}: {
  person: FoundPerson
  /** No default: whoever adds chooses it. */
  role: MemberRole | undefined
  roles: readonly MemberRole[]
  roleError?: string | undefined
  onRoleChange: (role: MemberRole) => void
  billing: Billing
  onBillingChange: (billing: Billing) => void
}) {
  const intl = useIntl()
  const name = displayName(person)
  const whole = fullName(person)
  return (
    <div className="flex flex-col gap-5" data-testid="person-picked">
      <div className="flex items-center gap-4">
        <PlayerAvatar player={person} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 text-lg font-semibold">
            <span className="truncate">{name}</span>
            <FieldHelp
              label={name}
              help={intl.formatMessage(
                { id: `create.player.existing.how.${person.account}` },
                { name },
              )}
            />
          </p>
          {whole === name ? null : <p className="truncate text-text-muted">{whole}</p>}
          <p className="truncate text-sm text-text-muted">
            <Known person={person} />
          </p>
        </div>
        <Standing person={person} />
      </div>
      <div data-testid="person-picked-role">
        <Segmented<MemberRole>
          label={intl.formatMessage({ id: 'create.player.role' })}
          showLabel
          required
          help={intl.formatMessage({ id: 'create.player.role.help' })}
          value={role}
          {...(roleError === undefined ? {} : { error: roleError })}
          onValueChange={onRoleChange}
          options={roles.map((value) => ({
            value,
            label: intl.formatMessage({ id: `member.role.${value}` }),
          }))}
        />
      </div>
      {/* Someone with an account is invited, and an invitation does not carry it: set it once they join. */}
      {person.account === 'guest' ? (
        <BillingField
          value={billing}
          onValueChange={onBillingChange}
          testId="person-picked-billing"
        />
      ) : null}
    </div>
  )
}
