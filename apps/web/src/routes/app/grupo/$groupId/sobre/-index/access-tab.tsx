import { inviteState, keeperViewOf, type Group, type InviteRequirement } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { createInvite, prototypeEnabled, setKeeperView, useInvites, useNow } from '@/lib/data'
import { Section } from '../../../../-shared/screen'
import { EntryPolicyEditor } from './entry-policy'
import { OverridesLog } from './overrides-log'
import { RevokeInvite } from './revoke-invite'
import { type Can } from '../../../../-shared/group-tabs'

/* Where sign-in is real, whoever opens a link signs in first, and nothing else is checked. */
const requirementLabel: Record<InviteRequirement, MessageKey> = prototypeEnabled
  ? {
      nothing: 'settings.invites.requires.nothing',
      phone: 'settings.invites.requires.phone',
      identity: 'settings.invites.requires.identity',
    }
  : {
      nothing: 'settings.invites.requires.account',
      phone: 'settings.invites.requires.account',
      identity: 'settings.invites.requires.account',
    }

/**
 * Who may come in, and how. The rules are shown to everyone; the invites and
 * the overrides are the organizers' own (who holds a link, who was let in
 * against the rules), so anyone else reads that they are kept there.
 */
export function AccessTab({ group, can }: { group: Group; can: Can }) {
  const intl = useIntl()
  const managesSessions = can('session.manage')

  return (
    <div className="grid grid-cols-1 gap-6 @4xl/screen:grid-cols-2 @4xl/screen:items-start @4xl/screen:gap-x-10">
      <Section
        title={intl.formatMessage({ id: 'settings.entry.title' })}
        help={intl.formatMessage({ id: 'settings.entry.description' })}
      >
        <EntryPolicyEditor group={group} editable={can('policy.edit')} />
      </Section>

      <Section
        title={intl.formatMessage({ id: 'settings.invites.title' })}
        help={intl.formatMessage({ id: 'settings.invites.description' })}
      >
        {managesSessions ? (
          <Invites group={group} />
        ) : (
          <Card>
            <p className="text-sm text-text-muted" data-testid="invites-organizers">
              <FormattedMessage id="about.access.invites.organizers" />
            </p>
          </Card>
        )}
      </Section>

      <Section
        title={intl.formatMessage({ id: 'settings.keeperView.title' })}
        help={intl.formatMessage({ id: 'settings.keeperView.description' })}
      >
        <Card data-testid="keeper-view">
          <Switch
            label={intl.formatMessage({ id: 'settings.keeperView.day' })}
            description={intl.formatMessage({ id: 'settings.keeperView.day.hint' })}
            checked={keeperViewOf(group) === 'day'}
            disabled={!can('policy.edit')}
            onCheckedChange={(checked) => {
              void setKeeperView({ groupId: group.id, keeperView: checked ? 'day' : 'job' })
            }}
          />
        </Card>
      </Section>

      {can('policy.edit') ? (
        <OverridesLog groupId={group.id} />
      ) : (
        <Section title={intl.formatMessage({ id: 'settings.overrides.title' })}>
          <Card>
            <p className="text-sm text-text-muted" data-testid="overrides-organizers">
              <FormattedMessage id="about.access.overrides.organizers" />
            </p>
          </Card>
        </Section>
      )}
    </div>
  )
}

/** Mounted only for who makes and revokes them, so nobody else reads the links. */
function Invites({ group }: { group: Group }) {
  const at = useNow()
  const invites = useInvites(group.id)

  return (
    <>
      {invites.length === 0 ? (
        <Card>
          <p className="text-sm text-text-muted" data-testid="invites-empty">
            <FormattedMessage id="about.access.invites.none" />
          </p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {invites.map((invite) => {
            const state = inviteState(invite, at)
            return (
              <li key={invite.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      <FormattedMessage id={requirementLabel[invite.requires]} />
                    </p>
                    <p className="text-sm text-text-muted">
                      {invite.maxUses === null ? (
                        <FormattedMessage
                          id="settings.invites.usesUnlimited"
                          values={{ uses: invite.uses }}
                        />
                      ) : (
                        <FormattedMessage
                          id="settings.invites.uses"
                          values={{ uses: invite.uses, max: invite.maxUses }}
                        />
                      )}
                    </p>
                  </div>
                  <Badge tone={state === 'open' ? 'positive' : 'neutral'}>
                    <FormattedMessage id={`settings.invites.state.${state}`} />
                  </Badge>
                  <Link
                    to="/i/$inviteId"
                    params={{ inviteId: invite.id }}
                    className={buttonClass({ variant: 'ghost', size: 'sm' })}
                  >
                    <FormattedMessage id="settings.invites.open" />
                  </Link>
                  {state === 'open' ? <RevokeInvite invite={invite} /> : null}
                </Card>
              </li>
            )
          })}
        </ul>
      )}
      <Button
        variant="secondary"
        data-testid="invite-create"
        onClick={() => {
          void createInvite({ groupId: group.id, requires: 'phone' })
        }}
      >
        <FormattedMessage id="settings.invites.new" />
      </Button>
    </>
  )
}
