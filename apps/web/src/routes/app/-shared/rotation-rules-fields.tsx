import {
  DrawRule,
  EntersRule,
  LeavesRule,
  maxWinLimit,
  minWinLimit,
  RotationRule,
  type RotationRules,
} from '@repo/domain'
import { useIntl } from 'react-intl'
import { Combobox } from '@/components/ui/combobox'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'

/** The limit a group starts from when it turns one on. */
const firstWinLimit = 3

/**
 * The five rules a group, or one pelada, prepares its next match by: the
 * usual change of match, a draw, a limit of wins in a row, who leaves and who
 * comes in. Only the controls: the group's page edits them live, a pelada's
 * settings hold them in its form. What reads only under "quem ganha fica" is
 * disabled under the other two, with the reason behind its "?".
 */
export function RotationRulesFields({
  value,
  onChange,
  disabled = false,
  testId,
}: {
  value: RotationRules
  onChange: (next: RotationRules) => void
  /** Shown, not changed: a pelada that follows its group. */
  disabled?: boolean
  testId: string
}) {
  const intl = useIntl()
  const winnerStays = value.rule === 'winnerStays'
  const onlyWinnerStays = intl.formatMessage({ id: 'rotation.onlyWinnerStays' })

  return (
    <div className="@container" data-testid={testId}>
      <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2">
        <Combobox
          label={intl.formatMessage({ id: 'rotation.rule' })}
          help={intl.formatMessage({ id: 'rotation.rule.help' })}
          required
          disabled={disabled}
          value={value.rule}
          data-testid={`${testId}-rule`}
          options={RotationRule.options.map((rule) => ({
            value: rule,
            label: intl.formatMessage({ id: `rotation.rule.${rule}` }),
          }))}
          onValueChange={(rule) => {
            onChange({ ...value, rule })
          }}
        />
        <Combobox
          label={intl.formatMessage({ id: 'rotation.draw' })}
          help={winnerStays ? intl.formatMessage({ id: 'rotation.draw.help' }) : onlyWinnerStays}
          required
          disabled={disabled || !winnerStays}
          value={value.draw}
          data-testid={`${testId}-draw`}
          options={DrawRule.options.map((draw) => ({
            value: draw,
            label: intl.formatMessage({ id: `rotation.draw.${draw}` }),
          }))}
          onValueChange={(draw) => {
            onChange({ ...value, draw })
          }}
        />
        <Combobox
          label={intl.formatMessage({ id: 'rotation.leaves' })}
          help={intl.formatMessage({ id: 'rotation.leaves.help' })}
          required
          disabled={disabled}
          value={value.leaves}
          data-testid={`${testId}-leaves`}
          options={LeavesRule.options.map((leaves) => ({
            value: leaves,
            label: intl.formatMessage({ id: `rotation.leaves.${leaves}` }),
          }))}
          onValueChange={(leaves) => {
            onChange({ ...value, leaves })
          }}
        />
        <Combobox
          label={intl.formatMessage({ id: 'rotation.enters' })}
          help={intl.formatMessage({ id: 'rotation.enters.help' })}
          required
          disabled={disabled}
          value={value.enters}
          data-testid={`${testId}-enters`}
          options={EntersRule.options.map((enters) => ({
            value: enters,
            label: intl.formatMessage({ id: `rotation.enters.${enters}` }),
          }))}
          onValueChange={(enters) => {
            onChange({ ...value, enters })
          }}
        />
        <div className="flex flex-col gap-3 @lg:col-span-2" data-testid={`${testId}-win-limit`}>
          <Switch
            label={intl.formatMessage({ id: 'rotation.winLimit' })}
            help={
              winnerStays ? intl.formatMessage({ id: 'rotation.winLimit.help' }) : onlyWinnerStays
            }
            disabled={disabled || !winnerStays}
            checked={value.winLimit !== undefined}
            onCheckedChange={(on) => {
              const rest = {
                rule: value.rule,
                draw: value.draw,
                leaves: value.leaves,
                enters: value.enters,
              }
              onChange(on ? { ...rest, winLimit: firstWinLimit } : rest)
            }}
          />
          {value.winLimit === undefined ? null : (
            <Stepper
              label={intl.formatMessage({ id: 'rotation.winLimit.count' })}
              required
              decreaseLabel={intl.formatMessage({ id: 'rotation.winLimit.less' })}
              increaseLabel={intl.formatMessage({ id: 'rotation.winLimit.more' })}
              min={minWinLimit}
              max={maxWinLimit}
              disabled={disabled || !winnerStays}
              value={value.winLimit}
              testId={`${testId}-win-limit-count`}
              onValueChange={(winLimit) => {
                onChange({ ...value, winLimit })
              }}
            />
          )}
        </div>
      </div>
    </div>
  )
}
