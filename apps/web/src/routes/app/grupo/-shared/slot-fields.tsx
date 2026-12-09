import { SlotMinutes, type TeamSize } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Combobox } from '@/components/ui/combobox'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { useFormat } from '@/lib/format'

/*
 * Parts of a usual day that read the same wherever a day is set: the Sobre's
 * day sheet (saved as they change, for a day that exists) and the
 * create-group flow (held until the group exists). Only the controls.
 */

/** Quarter hours from half an hour to five: a day's usual lengths. */
const lengths: readonly SlotMinutes[] = Array.from({ length: 19 }, (_, index) => 30 + index * 15)

export function SlotDurationField({
  minutes,
  onChange,
  disabled = false,
  testId = 'slot-duration',
}: {
  minutes: SlotMinutes
  onChange: (minutes: SlotMinutes) => void
  disabled?: boolean
  testId?: string
}) {
  const intl = useIntl()
  const format = useFormat()
  const options = [...new Set([...lengths, minutes])]
    .sort((a, b) => a - b)
    .map((length) => ({ value: String(length), label: format.duration(length) }))

  return (
    <Combobox
      label={intl.formatMessage({ id: 'group.slot.duration' })}
      required
      value={String(minutes)}
      options={options}
      disabled={disabled}
      data-testid={testId}
      onValueChange={(next) => {
        const length = SlotMinutes.safeParse(Number(next))
        if (length.success) onChange(length.data)
      }}
    />
  )
}

/**
 * How many a side the group plays that day: the court's own number, or one of
 * the group's. `undefined` is the court's. One sub-section, titled, so the
 * switch and the number read as one question wherever a day is set.
 */
export function SlotSizeFields({
  playersPerTeam,
  courtSize,
  onChange,
  disabled = false,
  testId = 'slot-size',
}: {
  playersPerTeam: TeamSize | undefined
  /** The court's own number, when the court is known. */
  courtSize: TeamSize | undefined
  onChange: (playersPerTeam: TeamSize | undefined) => void
  disabled?: boolean
  testId?: string
}) {
  const intl = useIntl()

  return (
    <fieldset className="flex min-w-0 flex-col gap-3" disabled={disabled} data-testid={testId}>
      <legend className="mb-3 text-sm font-semibold text-text-muted">
        <FormattedMessage id="group.slot.section.size" />
      </legend>
      <Switch
        label={intl.formatMessage({ id: 'group.slot.size.own' })}
        help={intl.formatMessage({ id: 'group.slot.size.help' })}
        checked={playersPerTeam !== undefined}
        disabled={disabled}
        onCheckedChange={(own) => {
          onChange(own ? (playersPerTeam ?? courtSize ?? 7) : undefined)
        }}
      />
      {playersPerTeam === undefined ? (
        courtSize === undefined ? null : (
          <p className="text-sm text-text-muted" data-testid={`${testId}-court`}>
            <FormattedMessage id="group.slot.size.court" values={{ size: courtSize }} />
          </p>
        )
      ) : (
        <Stepper
          label={intl.formatMessage({ id: 'group.slot.size' })}
          required
          decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
          increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
          min={2}
          max={11}
          value={playersPerTeam}
          disabled={disabled}
          testId={`${testId}-count`}
          onValueChange={(next) => {
            onChange(next)
          }}
        />
      )}
    </fieldset>
  )
}
