import {
  Line,
  Position,
  displayName,
  lineOf,
  type Billing,
  type MemberRole,
  type Membership,
  type Player,
} from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Combobox } from '@/components/ui/combobox'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { removeMember, setMemberPosition, updateMember } from '@/lib/data'

const roles: readonly MemberRole[] = ['admin', 'member', 'guest']
const billings: readonly Billing[] = ['monthly', 'dropIn', 'hired']

/**
 * What an organizer can change about a member: role, how they pay, position,
 * or end the membership. The player and their history are never deleted.
 */
export function MemberEditor({ membership, player }: { membership: Membership; player: Player }) {
  const intl = useIntl()
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const name = displayName(player)

  return (
    <Card className="flex flex-col gap-4" data-testid="member-editor">
      <p className="font-semibold">
        <FormattedMessage id="member.edit.title" />
      </p>
      <Segmented
        label={intl.formatMessage({ id: 'member.edit.role' })}
        showLabel
        required
        value={membership.role}
        onValueChange={(role) => {
          void updateMember({ membershipId: membership.id, role })
        }}
        options={roles.map((role) => ({
          value: role,
          label: intl.formatMessage({ id: `member.role.${role}` }),
        }))}
      />
      <Segmented
        label={intl.formatMessage({ id: 'member.edit.billing' })}
        showLabel
        required
        value={membership.billing}
        onValueChange={(billing) => {
          void updateMember({ membershipId: membership.id, billing })
        }}
        options={billings.map((billing) => ({
          value: billing,
          label: intl.formatMessage({ id: `member.billing.${billing}` }),
        }))}
      />
      {/* Thirteen positions read faster grouped by line, in pitch order. */}
      {/* Optional: a player may have no position, and one can be taken off. */}
      <Combobox
        label={intl.formatMessage({ id: 'member.edit.position' })}
        value={player.position ?? ''}
        data-testid="member-position"
        options={[
          { value: '', label: intl.formatMessage({ id: 'position.none' }) },
          ...Line.options.flatMap((line) =>
            Position.options
              .filter((position) => lineOf(position) === line)
              .map((position) => ({
                value: position,
                label: intl.formatMessage({ id: `position.${position}` }),
                group: intl.formatMessage({ id: `line.${line}` }),
              })),
          ),
        ]}
        onValueChange={(next) => {
          const position = Position.safeParse(next)
          void setMemberPosition({
            membershipId: membership.id,
            position: position.success ? position.data : null,
          })
        }}
      />
      <Button
        variant="danger"
        data-testid="member-remove"
        onClick={() => {
          setConfirming(true)
        }}
      >
        <FormattedMessage id="member.remove" />
      </Button>

      {/* Ending a membership cannot be put back with one tap, so it asks first. */}
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={confirming}
        onOpenChange={setConfirming}
        title={intl.formatMessage({ id: 'member.remove.title' }, { name })}
        description={intl.formatMessage({ id: 'member.remove.description' })}
        footer={
          <div className="flex flex-col gap-2">
            <Button
              variant="danger"
              fullWidth
              data-testid="member-remove-confirm"
              onClick={() => {
                void removeMember({ membershipId: membership.id }).then((removed) => {
                  setConfirming(false)
                  if (!removed) return
                  void navigate({
                    to: '/app/grupo/$groupId/jogadores',
                    params: { groupId: membership.groupId },
                  })
                })
              }}
            >
              <FormattedMessage id="member.remove.confirm" />
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setConfirming(false)
              }}
            >
              <FormattedMessage id="member.remove.keep" />
            </Button>
          </div>
        }
      />
    </Card>
  )
}
