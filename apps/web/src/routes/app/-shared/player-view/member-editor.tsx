import { billingOf, displayName, type MemberRole, type Membership, type Player } from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { removeMember, updateMember, useMemberships } from '@/lib/data'
import { BillingField } from '../billing-field'

const roles: readonly MemberRole[] = ['admin', 'member', 'guest']

/**
 * The player and their history are never deleted. The main position is on the
 * player, so it is edited with their details. On one's own row (`self`) leaving
 * the group is not offered here, and giving up organizing asks first: only
 * another organizer can give it back.
 */
export function MemberEditor({
  membership,
  player,
  self = false,
}: {
  membership: Membership
  player: Player
  self?: boolean
}) {
  const intl = useIntl()
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const [stepDown, setStepDown] = useState<MemberRole>()
  const name = displayName(player)
  /* The API refuses to leave a group with no organizer: say why before, not after. */
  const memberships = useMemberships(membership.groupId)
  const onlyOrganizer = memberships.filter((each) => each.role === 'admin').length === 1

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
          if (self && membership.role === 'admin' && role !== 'admin') {
            setStepDown(role)
            return
          }
          void updateMember({ membershipId: membership.id, role })
        }}
        options={roles.map((role) => ({
          value: role,
          label: intl.formatMessage({ id: `member.role.${role}` }),
        }))}
      />
      <BillingField
        value={billingOf(membership)}
        onValueChange={(billing) => {
          void updateMember({ membershipId: membership.id, billing })
        }}
      />
      {self ? null : (
        <Button
          variant="danger"
          data-testid="member-remove"
          onClick={() => {
            setConfirming(true)
          }}
        >
          <FormattedMessage id="member.remove" />
        </Button>
      )}

      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={stepDown !== undefined}
        onOpenChange={(open) => {
          if (!open) setStepDown(undefined)
        }}
        title={intl.formatMessage({ id: 'member.stepDown.title' })}
        description={intl.formatMessage({
          id: onlyOrganizer ? 'member.stepDown.only' : 'member.stepDown.description',
        })}
        footer={
          <div className="flex flex-col gap-2">
            {onlyOrganizer ? null : (
              <Button
                variant="danger"
                fullWidth
                data-testid="member-step-down-confirm"
                onClick={() => {
                  if (stepDown === undefined) return
                  void updateMember({ membershipId: membership.id, role: stepDown }).then(() => {
                    setStepDown(undefined)
                  })
                }}
              >
                <FormattedMessage id="member.stepDown.confirm" />
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => {
                setStepDown(undefined)
              }}
            >
              <FormattedMessage id="member.remove.keep" />
            </Button>
          </div>
        }
      />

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
