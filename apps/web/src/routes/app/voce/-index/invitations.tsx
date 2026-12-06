import { displayName, type PlayerId } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { answerGroupInvitation, useGroups, useMyInvitations, usePlayers } from '@/lib/data'
import { GroupMark } from '../../-shared/group-mark'
import { Section } from '../../-shared/screen'

/**
 * Groups asking the person to join (C12.42): someone with an account is never
 * put in a group without saying yes. Each shows the group, who asked and the
 * role offered, with the answer right there. Nothing is drawn when nobody
 * asked. Confirmed by the API first: joining a group is not optimistic.
 */
export function Invitations({ viewerId }: { viewerId: PlayerId }) {
  const intl = useIntl()
  const invitations = useMyInvitations(viewerId)
  const groups = useGroups()
  const players = usePlayers()
  const [answering, setAnswering] = useState<{ id: string; accept: boolean }>()
  const rows = invitations.flatMap((invitation) => {
    const group = groups.find((each) => each.id === invitation.groupId)
    return group ? [{ invitation, group }] : []
  })
  if (rows.length === 0) return null

  async function answer(id: string, accept: boolean): Promise<void> {
    setAnswering({ id, accept })
    await answerGroupInvitation({ invitationId: id, accept })
    setAnswering(undefined)
  }

  return (
    <Section
      title={intl.formatMessage({ id: 'you.invitations.title' })}
      help={intl.formatMessage({ id: 'you.invitations.help' })}
    >
      <ul className="flex flex-col gap-2" data-testid="you-invitations">
        {rows.map(({ invitation, group }) => {
          const by = players.get(invitation.invitedBy)
          return (
            <li key={invitation.id}>
              <Card
                className="flex flex-col gap-3 @md/screen:flex-row @md/screen:items-center"
                data-testid={`you-invitation-${invitation.id}`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <GroupMark group={group} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{group.name}</p>
                    {by === undefined ? null : (
                      <p className="text-sm text-text-muted">
                        <FormattedMessage
                          id="you.invitations.by"
                          values={{
                            name: displayName(by),
                            role: intl.formatMessage({ id: `member.role.${invitation.role}` }),
                          }}
                        />
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    className="flex-1 @md/screen:flex-none"
                    pending={answering?.id === invitation.id && !answering.accept}
                    disabled={answering !== undefined}
                    data-testid={`you-invitation-decline-${invitation.id}`}
                    onClick={() => {
                      void answer(invitation.id, false)
                    }}
                  >
                    <FormattedMessage id="you.invitations.decline" />
                    <span className="sr-only">{group.name}</span>
                  </Button>
                  <Button
                    className="flex-1 @md/screen:flex-none"
                    pending={answering?.id === invitation.id && answering.accept}
                    disabled={answering !== undefined}
                    data-testid={`you-invitation-accept-${invitation.id}`}
                    onClick={() => {
                      void answer(invitation.id, true)
                    }}
                  >
                    <FormattedMessage id="you.invitations.accept" />
                    <span className="sr-only">{group.name}</span>
                  </Button>
                </div>
              </Card>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
