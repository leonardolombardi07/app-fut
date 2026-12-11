import { SessionMinutes } from '@repo/domain'
import { Combobox } from '@/components/ui/combobox'
import { useFormat } from '@/lib/format'

/** Quarter hours from half an hour to five: the lengths a day usually has. */
const lengths: readonly number[] = Array.from({ length: 19 }, (_, index) => 30 + index * 15)

/**
 * How long a day lasts, as a usual day and a pelada say it: a list of
 * quarter hours, with the length already set kept among them however odd it
 * is (a day played for 93 minutes). `undefined` is not said yet.
 */
export function DurationField({
  label,
  minutes,
  onChange,
  placeholder,
  help,
  required = true,
  disabled = false,
  testId,
}: {
  label: string
  minutes: number | undefined
  onChange: (minutes: number) => void
  placeholder?: string
  help?: string
  required?: boolean
  disabled?: boolean
  testId: string
}) {
  const format = useFormat()
  const options = [...new Set(minutes === undefined ? lengths : [...lengths, minutes])]
    .sort((a, b) => a - b)
    .map((length) => ({ value: String(length), label: format.duration(length) }))

  return (
    <Combobox
      label={label}
      required={required}
      value={minutes === undefined ? undefined : String(minutes)}
      options={options}
      disabled={disabled}
      {...(placeholder === undefined ? {} : { placeholder })}
      {...(help === undefined ? {} : { help })}
      data-testid={testId}
      onValueChange={(next) => {
        const length = SessionMinutes.safeParse(Number(next))
        if (length.success) onChange(length.data)
      }}
    />
  )
}
