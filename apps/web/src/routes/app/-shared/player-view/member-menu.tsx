import {
  PersonId,
  displayName,
  organizerMayUnlink,
  unlinkDaysLeft,
  type GroupId,
  type Player,
} from '@repo/domain'
import { EyeOff, History, Merge, Send, Unlink, UserMinus, UserX } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { MenuItem } from '@/components/ui/menu'
import {
  forgetPlayer,
  removeMember,
  unlinkPlayer,
  useGroup,
  useNow,
  useStanding,
  useViewer,
} from '@/lib/data'
import { erasuresShown } from '@/lib/unfinished'
import { ConfirmDelete, MoreMenu } from '../confirm-delete'
import { JoinSheet } from './join-sheet'
import { LinkLogSheet } from './link-log-sheet'
import { OfferSheet } from './offer-sheet'

type Open = 'remove' | 'offer' | 'undo' | 'join' | 'log' | 'notMe' | 'forget'

/**
 * The rare acts on one member, under "...": who the record is (send it to
 * the person, undo a link while the 30 days last, join two records of one
 * person, the log of it), forgetting a guest no person holds, and taking
 * them out. Each asks first or opens its
 * sheet. For organizers (`roster.edit`); a person looking at a group's record
 * linked to them finds "this is not me" here instead. Never shown on an
 * account's own profile, which shares its Person's id: there, leaving the
 * group is the way out.
 */
export function MemberMenu({
  groupId,
  player,
  onRemoved,
}: {
  groupId: GroupId
  player: Player
  /** After they are out, or joined into another: close the panel, or leave the profile. */
  onRemoved: () => void
}) {
  const intl = useIntl()
  const viewer = useViewer()
  const at = useNow()
  const group = useGroup(groupId)
  const { can } = useStanding(groupId, viewer.playerId)
  const { membership } = useStanding(groupId, player.id)
  const [open, setOpen] = useState<Open>()
  const name = displayName(player)
  /* The Person's own profile carries the Person's id: that link is the account, never undone here. */
  const ownProfile = player.personId !== undefined && player.personId === PersonId.parse(player.id)
  const linked = player.personId !== undefined && !ownProfile
  const mine = linked && player.personId === PersonId.parse(viewer.accountId)
  const organizes = can('roster.edit') && viewer.playerId !== player.id
  if (!membership || (!organizes && !mine)) return null
  const undoable = organizes && linked && !mine && organizerMayUnlink(player.linkedAt, at)
  const daysLeft = unlinkDaysLeft(player.linkedAt, at)
  /* A record nobody holds, not forgotten yet: a person erases their own account instead. */
  const forgettable =
    erasuresShown && organizes && player.personId === undefined && player.forgotten === undefined

  function shut(next: boolean) {
    if (!next) setOpen(undefined)
  }

  return (
    <>
      <MoreMenu testId="member-more">
        {organizes && player.personId === undefined ? (
          <MenuItem
            icon={<Send />}
            testId="member-more-offer"
            onSelect={() => {
              setOpen('offer')
            }}
          >
            {intl.formatMessage({ id: 'link.menu.offer' })}
          </MenuItem>
        ) : null}
        {undoable ? (
          <MenuItem
            icon={<Unlink />}
            testId="member-more-undo-link"
            onSelect={() => {
              setOpen('undo')
            }}
          >
            <span className="flex min-w-0 flex-col">
              {intl.formatMessage({ id: 'link.menu.undo' })}
              <span className="text-xs font-normal text-text-muted">
                {intl.formatMessage({ id: 'link.menu.undo.left' }, { days: daysLeft ?? 0 })}
              </span>
            </span>
          </MenuItem>
        ) : null}
        {organizes && player.personId === undefined ? (
          <MenuItem
            icon={<Merge />}
            testId="member-more-join"
            onSelect={() => {
              setOpen('join')
            }}
          >
            {intl.formatMessage({ id: 'link.menu.join' })}
          </MenuItem>
        ) : null}
        {organizes ? (
          <MenuItem
            icon={<History />}
            testId="member-more-link-log"
            onSelect={() => {
              setOpen('log')
            }}
          >
            {intl.formatMessage({ id: 'link.menu.log' })}
          </MenuItem>
        ) : null}
        {mine ? (
          <MenuItem
            tone="danger"
            icon={<UserX />}
            testId="member-more-not-me"
            onSelect={() => {
              setOpen('notMe')
            }}
          >
            {intl.formatMessage({ id: 'link.menu.notMe' })}
          </MenuItem>
        ) : null}
        {forgettable ? (
          <MenuItem
            tone="danger"
            icon={<EyeOff />}
            testId="member-more-forget"
            onSelect={() => {
              setOpen('forget')
            }}
          >
            {intl.formatMessage({ id: 'link.menu.forget' })}
          </MenuItem>
        ) : null}
        {organizes ? (
          <MenuItem
            tone="danger"
            icon={<UserMinus />}
            testId="member-more-remove"
            onSelect={() => {
              setOpen('remove')
            }}
          >
            {intl.formatMessage({ id: 'member.remove' })}
          </MenuItem>
        ) : null}
      </MoreMenu>
      <ConfirmDelete
        open={open === 'remove'}
        onOpenChange={shut}
        title={intl.formatMessage({ id: 'member.remove.title' }, { name })}
        description={intl.formatMessage({ id: 'member.remove.description' })}
        confirm={intl.formatMessage({ id: 'member.remove.confirm' })}
        testId="member-more-remove-dialog"
        onConfirm={async () => {
          const removed = await removeMember({ membershipId: membership.id })
          if (removed) onRemoved()
          return removed
        }}
      />
      <ConfirmDelete
        open={open === 'forget'}
        onOpenChange={shut}
        title={intl.formatMessage({ id: 'link.forget.title' }, { name })}
        description={intl.formatMessage({ id: 'link.forget.description' })}
        confirm={intl.formatMessage({ id: 'link.forget.confirm' })}
        testId="member-more-forget-dialog"
        onConfirm={() => forgetPlayer({ groupId, playerId: player.id })}
      />
      <ConfirmDelete
        open={open === 'undo'}
        onOpenChange={shut}
        title={intl.formatMessage({ id: 'link.undo.title' }, { name })}
        description={intl.formatMessage({ id: 'link.undo.description' })}
        confirm={intl.formatMessage({ id: 'link.undo.confirm' })}
        testId="member-more-undo-link-dialog"
        onConfirm={() => unlinkPlayer({ playerId: player.id })}
      />
      <ConfirmDelete
        open={open === 'notMe'}
        onOpenChange={shut}
        title={intl.formatMessage({ id: 'link.notMe.title' })}
        description={intl.formatMessage(
          { id: 'link.notMe.description' },
          { group: group?.name ?? '', name },
        )}
        confirm={intl.formatMessage({ id: 'link.notMe.confirm' })}
        testId="member-more-not-me-dialog"
        onConfirm={async () => {
          const unlinked = await unlinkPlayer({ playerId: player.id })
          if (unlinked) onRemoved()
          return unlinked
        }}
      />
      {organizes ? (
        <>
          <OfferSheet
            groupId={groupId}
            player={player}
            role={membership.role}
            open={open === 'offer'}
            onOpenChange={shut}
          />
          <JoinSheet
            groupId={groupId}
            player={player}
            open={open === 'join'}
            onOpenChange={shut}
            onJoinedAway={onRemoved}
          />
          <LinkLogSheet
            groupId={groupId}
            player={player}
            open={open === 'log'}
            onOpenChange={shut}
          />
        </>
      ) : null}
    </>
  )
}
