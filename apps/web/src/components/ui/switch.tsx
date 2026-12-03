import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { useId } from 'react'
import { FieldHelp } from './field'

type SwitchProps = {
  label: string
  /**
   * Shown under the label: only what people must read to choose. An
   * explanation goes in `help`.
   */
  description?: string
  /** An explanation behind a "?" beside the label. */
  help?: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
}

/** A labelled on/off setting. The whole row is the touch target. */
export function Switch({
  label,
  description,
  help,
  checked,
  onCheckedChange,
  disabled,
}: SwitchProps) {
  const labelId = useId()
  const descriptionId = useId()
  const control = (
    <BaseSwitch.Root
      aria-labelledby={labelId}
      aria-describedby={description === undefined ? undefined : descriptionId}
      checked={checked}
      onCheckedChange={onCheckedChange}
      {...(disabled === undefined ? {} : { disabled })}
      className="flex h-7 w-12 shrink-0 items-center rounded-full border border-text bg-surface p-0.5 transition-colors data-checked:bg-action data-disabled:opacity-50"
    >
      <BaseSwitch.Thumb className="size-5 rounded-full bg-text transition-transform data-checked:translate-x-5 data-checked:bg-on-action" />
    </BaseSwitch.Root>
  )
  const text = (
    <span className="flex min-w-0 flex-col justify-center">
      <span id={labelId} className="font-semibold">
        {label}
      </span>
      {description === undefined ? null : (
        <span id={descriptionId} className="text-sm text-text-muted">
          {description}
        </span>
      )}
    </span>
  )
  if (help !== undefined) {
    return (
      /*
       * The "?" is a button and must not sit inside the label, or the label
       * would name it and a tap on the row would open the help. The label
       * takes the row's display, so its text and switch still lay out in it:
       * the text and the space from the "?" to the switch fill the row's
       * height, and a tap on either toggles.
       */
      <div className="flex min-h-11 items-stretch gap-1">
        <label className="contents">
          {text}
          <span className="order-last flex min-h-11 flex-1 items-center justify-end py-2 pl-3">
            {control}
          </span>
        </label>
        <span className="flex items-center">
          <FieldHelp label={label} help={help} />
        </span>
      </div>
    )
  }
  return (
    /*
     * The wrapping label makes the whole row tappable; the explicit ids give the
     * switch its accessible name, which the wrapper alone does not.
     */
    <label className="flex min-h-11 items-center justify-between gap-4 py-2">
      {text}
      {control}
    </label>
  )
}
