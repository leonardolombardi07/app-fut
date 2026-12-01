import { inviteState, type Group, type InviteRequirement } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { createInvite, now, useInvites } from '@/lib/data'
import { Section } from '../../../../-shared/screen'
import { EntryPolicyEditor } from './entry-policy'
import { Identity } from './identity'
import { LedgerSettings } from './ledger-settings'
import { OverridesLog } from './overrides-log'
import { SessionDefaults } from './session-defaults'
import { type Can } from './tabs'

const requirementLabel: Record<InviteRequirement, MessageKey> = {
  nothing: 'settings.invites.requires.nothing',
  phone: 'settings.invites.requires.phone',
  identity: 'settings.invites.requires.identity',
}

/** What organizers change about the group. Each block is live and gated by its own permission. */
export function SettingsTab({ group, can }: { group: Group; can: Can }) {
  const intl = useIntl()
  const invites = useInvites(group.id)
  const managesSessions = can('session.manage')

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start lg:gap-x-10">
      <Section title={intl.formatMessage({ id: 'settings.identity.title' })}>
        <Identity group={group} editable={can('group.edit')} />
      </Section>

      <Section title={intl.formatMessage({ id: 'settings.entry.title' })}>
        <EntryPolicyEditor group={group} editable={can('policy.edit')} />
      </Section>

      <Section title={intl.formatMessage({ id: 'settings.session.title' })}>
        <SessionDefaults group={group} editable={managesSessions} />
      </Section>

      <Section title={intl.formatMessage({ id: 'ledger.settings.title' })}>
        <LedgerSettings group={group} editable={can('ledger.edit')} />
      </Section>

      <Section title={intl.formatMessage({ id: 'settings.invites.title' })}>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="settings.invites.description" />
        </p>
        <ul className="flex flex-col gap-2">
          {invites.map((invite) => {
            const state = inviteState(invite, now())
            return (
              <li key={invite.id}>
                <Card className="flex items-center justify-between gap-3">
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
                </Card>
              </li>
            )
          })}
        </ul>
        {managesSessions ? (
          <Button
            variant="secondary"
            data-testid="invite-create"
            onClick={() => {
              void createInvite({ groupId: group.id, requires: 'phone' })
            }}
          >
            <FormattedMessage id="settings.invites.new" />
          </Button>
        ) : null}
      </Section>

      {can('policy.edit') ? <OverridesLog groupId={group.id} /> : null}
    </div>
  )
}
