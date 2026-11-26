import { type ComponentProps, useId } from 'react'
import { cn } from '@/lib/cn'

export type FieldChrome = {
  label: string
  /** Help shown under the field while there is no error. */
  hint?: string
  /** When set, the field is marked invalid and this replaces the hint. */
  error?: string
}

export const control =
  'w-full rounded-xl border border-border bg-surface px-4 text-base text-text placeholder:text-text-muted aria-invalid:border-danger'

/** Label above, hint or error below. `labelId` lets a control that is not labelable by `for` point at it. */
export function Chrome({
  id,
  label,
  hint,
  error,
  labelId,
  children,
}: FieldChrome & { id: string; labelId?: string; children: React.ReactNode }) {
  const message = error ?? hint
  return (
    <div className="flex flex-col gap-1.5">
      <label id={labelId} htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children}
      {message === undefined ? null : (
        <p
          id={`${id}-message`}
          className={cn('text-sm', error === undefined ? 'text-text-muted' : 'text-danger')}
        >
          {message}
        </p>
      )}
    </div>
  )
}

export function TextField({
  label,
  hint,
  error,
  className,
  ...props
}: FieldChrome & Omit<ComponentProps<'input'>, 'id'>) {
  const id = useId()
  const described = error !== undefined || hint !== undefined
  return (
    <Chrome
      id={id}
      label={label}
      {...(hint === undefined ? {} : { hint })}
      {...(error === undefined ? {} : { error })}
    >
      <input
        id={id}
        aria-invalid={error !== undefined || undefined}
        aria-describedby={described ? `${id}-message` : undefined}
        className={cn(control, 'min-h-12', className)}
        {...props}
      />
    </Chrome>
  )
}

export function TextArea({
  label,
  hint,
  error,
  className,
  ...props
}: FieldChrome & Omit<ComponentProps<'textarea'>, 'id'>) {
  const id = useId()
  const described = error !== undefined || hint !== undefined
  return (
    <Chrome
      id={id}
      label={label}
      {...(hint === undefined ? {} : { hint })}
      {...(error === undefined ? {} : { error })}
    >
      <textarea
        id={id}
        aria-invalid={error !== undefined || undefined}
        aria-describedby={described ? `${id}-message` : undefined}
        className={cn(control, 'min-h-32 py-3', className)}
        {...props}
      />
    </Chrome>
  )
}
