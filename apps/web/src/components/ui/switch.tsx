import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { useId } from 'react'

type SwitchProps = {
  label: string
  /** What turning it on does, in one line. */
  description?: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
}

/** A labelled on/off setting. The whole row is the touch target. */
export function Switch({ label, description, checked, onCheckedChange, disabled }: SwitchProps) {
  const labelId = useId()
  const descriptionId = useId()
  return (
    /*
     * The wrapping label makes the whole row tappable; the explicit ids give the
     * switch its accessible name, which the wrapper alone does not.
     */
    <label className="flex min-h-11 items-center justify-between gap-4 py-2">
      <span className="flex flex-col">
        <span id={labelId} className="font-semibold">
          {label}
        </span>
        {description === undefined ? null : (
          <span id={descriptionId} className="text-sm text-text-muted">
            {description}
          </span>
        )}
      </span>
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
    </label>
  )
}
