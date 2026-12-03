import { displayName, type Group, type MembershipId } from '@repo/domain'
import { UserMinus } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Combobox } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import { updateMember, useMemberships, usePlayers, useViewer } from '@/lib/data'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { PlayerRow } from '../../../../-shared/player-row'
import { Section } from '../../../../-shared/screen'

/**
 * Who runs the group. An organizer with the roster in hand makes another
 * member one, or takes it back. Never themselves, so nobody locks themselves
 * out by a slip, and never the last one, which the API refuses anyway.
 */
export function Organizers({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
  const viewer = useViewer()
  const memberships = useMemberships(group.id)
  const players = usePlayers()
  const rows = memberships.flatMap((membership) => {
    const player = players.get(membership.playerId)
    return player ? [{ membership, player, name: displayName(player) }] : []
  })
  const admins = rows.filter((row) => row.membership.role === 'admin')
  const others = rows
    .filter((row) => row.membership.role !== 'admin')
    .sort((a, b) => a.name.localeCompare(b.name))

  return (
    <Section title={intl.formatMessage({ id: 'group.overview.organizers' })}>
      <Card className="py-1">
        <ul className="divide-y divide-border" data-testid="overview-organizers">
          {admins.map(({ membership, player, name }) => (
            <PlayerRow
              key={player.id}
              player={player}
              trailing={
                editable && player.id !== viewer.playerId && admins.length > 1 ? (
                  <IconButton
                    label={intl.formatMessage({ id: 'group.overview.organizers.remove' }, { name })}
                    data-testid="organizer-remove"
                    onClick={() => {
                      void updateMember({ membershipId: membership.id, role: 'member' })
                    }}
                  >
                    <UserMinus aria-hidden="true" />
                  </IconButton>
                ) : undefined
              }
            />
          ))}
        </ul>
      </Card>
      {editable && others.length > 0 ? (
        <>
          <Combobox<MembershipId>
            label={intl.formatMessage({ id: 'group.overview.organizers.add' })}
            placeholder={intl.formatMessage({ id: 'group.overview.organizers.pick' })}
            value={undefined}
            options={others.map(({ membership, player, name }) => ({
              value: membership.id,
              label: name,
              media: <PlayerAvatar player={player} size="sm" zoomable={false} />,
            }))}
            onValueChange={(membershipId) => {
              void updateMember({ membershipId, role: 'admin' })
            }}
            data-testid="organizer-add"
          />
          <p className="text-sm text-text-muted">
            <FormattedMessage id="group.overview.organizers.hint" />
          </p>
        </>
      ) : null}
    </Section>
  )
}
