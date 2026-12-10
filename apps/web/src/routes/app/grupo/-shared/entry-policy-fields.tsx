import { type EntryRule } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { prototypeEnabled } from '@/lib/data'
import { identityShown } from '@/lib/unfinished'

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

/*
 * What each switch says. Where sign-in is real the phone signal is an account;
 * where identity verification is hidden, "trusted" is passed by a vouch alone
 * (the stored rule keeps its identity branch, which nobody meets there).
 */
const toggleLabel: Record<Toggle, { label: MessageKey; hint: MessageKey }> = {
  phone: prototypeEnabled
    ? { label: 'settings.entry.phone', hint: 'settings.entry.phone.hint' }
    : { label: 'settings.entry.account', hint: 'settings.entry.account.hint' },
  trusted: identityShown
    ? { label: 'settings.entry.trusted', hint: 'settings.entry.trusted.hint' }
    : { label: 'settings.entry.vouched', hint: 'settings.entry.vouched.hint' },
  noDebt: { label: 'settings.entry.noDebt', hint: 'settings.entry.noDebt.hint' },
  minGames: { label: 'settings.entry.minGames', hint: 'settings.entry.minGames.hint' },
  reliable: { label: 'settings.entry.reliable', hint: 'settings.entry.reliable.hint' },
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

export function activeToggles(policy: EntryRule): Set<Toggle> {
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

/**
 * The switches the policy is turned with. Only the controls: the Sobre saves
 * each flip at once, the create-group flow holds the policy until the group
 * exists.
 */
export function EntryPolicyFields({
  value,
  onChange,
  disabled = false,
}: {
  value: EntryRule
  onChange: (policy: EntryRule) => void
  disabled?: boolean
}) {
  const intl = useIntl()
  const active = activeToggles(value)
  return (
    <>
      <Card className="divide-y divide-border py-1" data-testid="entry-policy">
        {toggles.map((toggle) => (
          <Switch
            key={toggle}
            label={intl.formatMessage({ id: toggleLabel[toggle].label })}
            help={intl.formatMessage({ id: toggleLabel[toggle].hint })}
            checked={active.has(toggle)}
            disabled={disabled}
            onCheckedChange={(checked) => {
              const next = new Set(active)
              if (checked) next.add(toggle)
              else next.delete(toggle)
              onChange(policyFrom(next))
            }}
          />
        ))}
      </Card>
      <Summary count={active.size} />
    </>
  )
}
