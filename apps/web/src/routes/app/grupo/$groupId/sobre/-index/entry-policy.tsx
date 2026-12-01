import { type EntryRule, type Group } from '@repo/domain'
import { Check } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { setEntryPolicy } from '@/lib/data'

/*
 * The entry policy is stored as a rule tree. It is edited and shown through
 * five plain switches; each switch maps to one rule under a top-level `all`.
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

function Summary({ count }: { count: number }) {
  return (
    <p role="status" className="text-sm font-semibold">
      {count === 0 ? (
        <FormattedMessage id="settings.entry.summary.open" />
      ) : (
        <FormattedMessage id="settings.entry.summary.rules" values={{ count }} />
      )}
    </p>
  )
}

/** The switches organizers turn the policy with. Live: each one is saved as it flips. */
export function EntryPolicyEditor({ group, editable }: { group: Group; editable: boolean }) {
  const intl = useIntl()
  const active = activeToggles(group.entryPolicy)
  return (
    <>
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
              void setEntryPolicy({ groupId: group.id, policy: policyFrom(next) })
            }}
          />
        ))}
      </Card>
      <Summary count={active.size} />
    </>
  )
}

/** What it takes to join, as everyone in the group reads it. */
export function EntryPolicySummary({ group }: { group: Group }) {
  const active = toggles.filter((toggle) => activeToggles(group.entryPolicy).has(toggle))
  return (
    <Card className="flex flex-col gap-3" data-testid="entry-summary">
      <Summary count={active.length} />
      {active.length === 0 ? null : (
        <ul className="flex flex-col gap-2">
          {active.map((toggle) => (
            <li key={toggle} className="flex items-start gap-2 text-sm">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-positive" />
              <span>
                <span className="font-semibold">
                  <FormattedMessage id={`settings.entry.${toggle}`} />
                </span>
                <span className="block text-text-muted">
                  <FormattedMessage id={`settings.entry.${toggle}.hint`} />
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
