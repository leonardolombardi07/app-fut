import { displayName, type Group } from '@repo/domain'
import { UserMinus } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import {
  addPlayer,
  coreSubject,
  updateMember,
  useMemberships,
  usePlayers,
  useViewer,
} from '@/lib/data'
import { PlayerRow } from '../../../../-shared/player-row'
import { Section } from '../../../../-shared/screen'
import { AddOrganizer } from '../../../-shared/add-organizer'

/**
 * An organizer makes another member one, adds someone new as one, or takes it back. Never themselves,
 * so nobody locks themselves out by a slip, and never the last one, which the
 * API refuses anyway.
 */
export function Organizers({
  group,
  editable,
  outside,
}: {
  group: Group
  editable: boolean
  /** Someone outside the group, sent no members: the section says so. */
  outside: boolean
}) {
  const intl = useIntl()
  if (outside) {
    return (
      <Section
        title={intl.formatMessage({ id: 'group.overview.organizers' })}
        help={intl.formatMessage({ id: 'group.overview.organizers.hint' })}
      >
        <Card>
          <p className="text-text-muted" data-testid="organizers-members">
            <FormattedMessage id="about.people.members" />
          </p>
        </Card>
      </Section>
    )
  }
  return <OrganizerList group={group} editable={editable} />
}

function OrganizerList({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
  const viewer = useViewer()
  const memberships = useMemberships(group.id)
  const players = usePlayers([coreSubject(group.id)])
  const rows = memberships.flatMap((membership) => {
    const player = players.get(membership.playerId)
    return player ? [{ membership, player, name: displayName(player) }] : []
  })
  const admins = rows.filter((row) => row.membership.role === 'admin')
  const others = rows
    .filter((row) => row.membership.role !== 'admin')
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ membership, player, name }) => ({ membershipId: membership.id, player, name }))

  return (
    <Section
      title={intl.formatMessage({ id: 'group.overview.organizers' })}
      help={intl.formatMessage({ id: 'group.overview.organizers.hint' })}
    >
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
      {editable ? (
        <AddOrganizer
          candidates={others}
          onPromote={(membershipId) => updateMember({ membershipId, role: 'admin' })}
          onAddNew={(person) =>
            addPlayer({ groupId: group.id, person: { ...person, role: 'admin' } }).then(
              (playerId) => playerId !== undefined,
            )
          }
        />
      ) : null}
    </Section>
  )
}
