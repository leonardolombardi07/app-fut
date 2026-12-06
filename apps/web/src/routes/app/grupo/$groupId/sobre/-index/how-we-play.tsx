import {
  centavos,
  GameFormat,
  parseCentavos,
  rotationRulesOf,
  type Centavos,
  type Group,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Stepper } from '@/components/ui/stepper'
import { setGroupDefaults, setGroupFees, useMemberships } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { RotationRulesFields } from '../../../../-shared/rotation-rules-fields'
import { Section } from '../../../../-shared/screen'
import { type Can } from '../../../../-shared/group-tabs'

type Fee = 'monthlyFee' | 'dropInFee'

const feeLabel = {
  monthlyFee: 'settings.fees.monthly',
  dropInFee: 'settings.fees.dropIn',
} as const satisfies Record<Fee, MessageKey>

/**
 * How the group plays and what it costs. Read as facts by everyone; an
 * organizer changes each fact in place, live, gated by its own permission.
 */
export function HowWePlay({ group, can }: { group: Group; can: Can }) {
  const intl = useIntl()
  const format = useFormat()
  const memberships = useMemberships(group.id)
  const regulars = memberships.filter((membership) => membership.role !== 'guest').length
  const defaults = can('session.manage')
  const fees = can('ledger.edit')
  const rotation = rotationRulesOf(undefined, group)

  return (
    <>
      <Section title={intl.formatMessage({ id: 'group.overview.how' })}>
        <Card className="flex flex-col gap-3" data-testid="overview-how">
          {defaults ? (
            <>
              <Segmented
                label={intl.formatMessage({ id: 'group.overview.format' })}
                showLabel
                required
                value={group.format}
                options={GameFormat.options.map((value) => ({
                  value,
                  label: intl.formatMessage({ id: `format.${value}` }),
                }))}
                onValueChange={(next) => {
                  void setGroupDefaults({ groupId: group.id, format: next })
                }}
              />
              <Stepper
                label={intl.formatMessage({ id: 'rules.size' })}
                help={intl.formatMessage({ id: 'settings.session.hint' })}
                required
                decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
                increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
                min={2}
                max={11}
                value={group.playersPerTeam}
                testId="group-size"
                onValueChange={(playersPerTeam) => {
                  void setGroupDefaults({ groupId: group.id, playersPerTeam })
                }}
              />
            </>
          ) : (
            <p className="text-sm text-text-muted">
              <FormattedMessage
                id="settings.fees.format"
                values={{
                  format: intl.formatMessage({ id: `format.${group.format}` }),
                  players: group.playersPerTeam,
                }}
              />
            </p>
          )}

          {fees ? (
            <div className="flex flex-col gap-3 border-t border-border pt-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FeeField group={group} fee="monthlyFee" />
                <FeeField group={group} fee="dropInFee" />
              </div>
            </div>
          ) : (
            <>
              <p className="flex justify-between gap-3">
                <FormattedMessage id="settings.fees.monthly" />
                <span className="font-semibold tabular-nums">{format.money(group.monthlyFee)}</span>
              </p>
              <p className="flex justify-between gap-3">
                <FormattedMessage id="settings.fees.dropIn" />
                <span className="font-semibold tabular-nums">{format.money(group.dropInFee)}</span>
              </p>
            </>
          )}

          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <p className="flex justify-between gap-3">
              <FormattedMessage id="group.overview.members" />
              <span className="font-semibold tabular-nums">{regulars}</span>
            </p>
            <p className="flex justify-between gap-3">
              <FormattedMessage id="group.overview.since" />
              <span className="font-semibold">
                {intl.formatDate(group.createdAt, { month: 'long', year: 'numeric' })}
              </span>
            </p>
          </div>
        </Card>
      </Section>
      {/* How the next match is prepared: every pelada follows it until it sets rules of its own. */}
      <Section
        title={intl.formatMessage({ id: 'rotation.title' })}
        help={intl.formatMessage({ id: 'rotation.about.text' })}
      >
        <Card data-testid="overview-rotation">
          {defaults ? (
            <RotationRulesFields
              testId="group-rotation"
              value={rotation}
              onChange={(next) => {
                void setGroupDefaults({ groupId: group.id, rotation: next })
              }}
            />
          ) : (
            <p className="text-sm text-text-muted">
              <FormattedMessage
                id="rotation.summary"
                values={{
                  rule: intl.formatMessage({ id: `rotation.rule.${rotation.rule}` }),
                  draw: intl.formatMessage({ id: `rotation.draw.${rotation.draw}` }),
                }}
              />
            </p>
          )}
        </Card>
      </Section>
    </>
  )
}

/** One price, typed in reais and saved on leaving the field, like the group's name. */
function FeeField({ group, fee }: { group: Group; fee: Fee }) {
  const intl = useIntl()
  const format = useFormat()
  const current = group[fee]
  const shown = format.money(current)

  function save(value: Centavos): void {
    void setGroupFees(
      fee === 'monthlyFee'
        ? { groupId: group.id, monthlyFee: value }
        : { groupId: group.id, dropInFee: value },
    )
  }

  return (
    <TextField
      /* A change from elsewhere shows at once. */
      key={current}
      label={intl.formatMessage({ id: feeLabel[fee] })}
      help={intl.formatMessage({ id: 'group.overview.fees.hint' })}
      inputMode="decimal"
      defaultValue={shown}
      data-testid={`group-${fee}`}
      onBlur={(event) => {
        const typed = event.target.value
        /* Emptied: free. */
        const value = typed.trim() === '' ? centavos(0) : parseCentavos(typed)
        if (value === undefined || value < 0) {
          event.target.value = shown
          return
        }
        if (value !== current) save(value)
        else event.target.value = shown
      }}
    />
  )
}
