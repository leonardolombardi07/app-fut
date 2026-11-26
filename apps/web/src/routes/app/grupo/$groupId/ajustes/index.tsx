import { inviteState, type EntryRule, type InviteRequirement } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, createFileRoute } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import {
  createInvite,
  now,
  setEntryPolicy,
  useGroup,
  useInvites,
  useStanding,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { Screen, Section } from '../../../-shared/screen'
import { Identity } from './-index/identity'
import { LedgerSettings } from './-index/ledger-settings'
import { SessionDefaults } from './-index/session-defaults'
import { OverridesLog } from './-index/overrides-log'

export const Route = createFileRoute('/app/grupo/$groupId/ajustes/')({
  component: SettingsScreen,
})

/*
 * The entry policy is stored as a rule tree. This screen edits it through five
 * plain switches; each switch maps to one rule under a top-level `all`.
 */
type Toggle = 'phone' | 'trusted' | 'noDebt' | 'minGames' | 'reliable'
const toggles: readonly Toggle[] = ['phone', 'trusted', 'noDebt', 'minGames', 'reliable']

const toggleRule: Record<Toggle, EntryRule> = {
  phone: { kind: 'signal', signal: 'phone' },
  trusted: {
    kind: 'any',
    rules: [
      { kind: 'signal', signal: 'identity' },
      { kind: 'signal', signal: 'vouched' },
    ],
  },
  noDebt: { kind: 'noDebt' },
  minGames: { kind: 'minGames', games: 10 },
  reliable: { kind: 'minReliability', percent: 85 },
}

function toggleOf(rule: EntryRule): Toggle | undefined {
  switch (rule.kind) {
    case 'signal':
      return rule.signal === 'phone' ? 'phone' : 'trusted'
    case 'any':
      return 'trusted'
    case 'noDebt':
      return 'noDebt'
    case 'minGames':
      return 'minGames'
    case 'minReliability':
      return 'reliable'
    case 'open':
    case 'all':
      return undefined
  }
}

function activeToggles(policy: EntryRule): Set<Toggle> {
  const rules = policy.kind === 'all' ? policy.rules : [policy]
  return new Set(rules.flatMap((rule) => toggleOf(rule) ?? []))
}

function policyFrom(active: ReadonlySet<Toggle>): EntryRule {
  const rules = toggles.filter((toggle) => active.has(toggle)).map((toggle) => toggleRule[toggle])
  return rules.length === 0 ? { kind: 'open' } : { kind: 'all', rules }
}

const requirementLabel: Record<InviteRequirement, MessageKey> = {
  nothing: 'settings.invites.requires.nothing',
  phone: 'settings.invites.requires.phone',
  identity: 'settings.invites.requires.identity',
}

function SettingsScreen() {
  const intl = useIntl()
  const format = useFormat()
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const invites = useInvites(groupId)
  const { can } = useStanding(groupId, viewer.playerId)

  if (!group) return null
  const active = activeToggles(group.entryPolicy)
  const editable = can('policy.edit')

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'settings.title' })}
      back={{ to: '/app/mais' }}
      className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-10"
    >
      {editable ? null : (
        <p className="rounded-xl border border-border bg-surface-muted p-3 text-sm lg:col-span-2">
          <FormattedMessage id="settings.onlyAdmin" />
        </p>
      )}

      <Section title={intl.formatMessage({ id: 'settings.identity.title' })}>
        <Identity group={group} editable={can('group.edit')} />
      </Section>

      <Section title={intl.formatMessage({ id: 'settings.entry.title' })}>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="settings.entry.description" />
        </p>
        <Card className="divide-y divide-border py-1" data-testid="entry-policy">
          {toggles.map((toggle) => (
            <Switch
              key={toggle}
              label={intl.formatMessage({ id: `settings.entry.${toggle}` })}
              description={intl.formatMessage({ id: `settings.entry.${toggle}.hint` })}
              checked={active.has(toggle)}
              disabled={!editable}
              onCheckedChange={(checked) => {
                const next = new Set(active)
                if (checked) next.add(toggle)
                else next.delete(toggle)
                void setEntryPolicy({ groupId, policy: policyFrom(next) })
              }}
            />
          ))}
        </Card>
        <p role="status" className="text-sm font-semibold">
          {active.size === 0 ? (
            <FormattedMessage id="settings.entry.summary.open" />
          ) : (
            <FormattedMessage id="settings.entry.summary.rules" values={{ count: active.size }} />
          )}
        </p>
      </Section>

      <Section title={intl.formatMessage({ id: 'settings.session.title' })}>
        <SessionDefaults group={group} editable={can('session.manage')} />
      </Section>

      <Section title={intl.formatMessage({ id: 'settings.fees.title' })}>
        <Card className="flex flex-col gap-2">
          <p className="text-sm text-text-muted">
            <FormattedMessage
              id="settings.fees.format"
              values={{
                format: intl.formatMessage({ id: `format.${group.format}` }),
                players: group.playersPerTeam,
              }}
            />
          </p>
          <p className="flex justify-between">
            <FormattedMessage id="settings.fees.monthly" />
            <span className="font-semibold">{format.money(group.monthlyFee)}</span>
          </p>
          <p className="flex justify-between">
            <FormattedMessage id="settings.fees.dropIn" />
            <span className="font-semibold">{format.money(group.dropInFee)}</span>
          </p>
        </Card>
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
                  <div className="min-w-0">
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
        {editable ? (
          <Button
            variant="secondary"
            data-testid="invite-create"
            onClick={() => {
              void createInvite({ groupId, requires: 'phone' })
            }}
          >
            <FormattedMessage id="settings.invites.new" />
          </Button>
        ) : null}
      </Section>

      {editable ? <OverridesLog groupId={groupId} /> : null}
    </Screen>
  )
}
