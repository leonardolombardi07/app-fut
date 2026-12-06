import { Asterisk, CircleHelp } from 'lucide-react'
import { type ComponentProps, useId } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { space, wordJoiner } from '@/lib/punctuation'
import { Popover } from './popover'

export type FieldChrome = {
  label: string
  /**
   * Shown under the field while there is no error. Only for what people must
   * read before filling it in; an explanation goes in `help`.
   */
  hint?: string
  /** An explanation behind a "?" beside the label: hover, tap or Enter opens it. */
  help?: string
  /** Marks the label with an asterisk; the control itself still needs `required`. */
  required?: boolean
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
  help,
  required = false,
  error,
  labelId,
  children,
}: FieldChrome & { id: string; labelId?: string; children: React.ReactNode }) {
  const message = error ?? hint
  return (
    /* Shrinks with its column, so a field in a grid never runs into the next one. */
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center gap-1">
        <label id={labelId} htmlFor={id} className="text-sm font-semibold">
          {label}
          {required ? <RequiredMark /> : null}
        </label>
        {help === undefined ? null : <FieldHelp label={label} help={help} />}
      </div>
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
  help,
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
      required={props.required === true}
      {...(hint === undefined ? {} : { hint })}
      {...(help === undefined ? {} : { help })}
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
  help,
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
      required={props.required === true}
      {...(hint === undefined ? {} : { hint })}
      {...(help === undefined ? {} : { help })}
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

/**
 * The asterisk people already read as "required", in the danger colour, with
 * the word itself for screen readers (the control's `required` says it too).
 */
export function RequiredMark() {
  const intl = useIntl()
  return (
    <>
      {/* A word joiner: the mark stays on the line of the label's last word instead of wrapping alone. */}
      <span aria-hidden="true">{wordJoiner}</span>
      <Asterisk aria-hidden="true" className="mb-1 ml-0.5 inline size-3 text-danger" />
      <span className="sr-only">
        {space}
        {intl.formatMessage({ id: 'field.required' })}
      </span>
    </>
  )
}

/**
 * The "?" beside a label. A card rather than a tooltip: readable type, room for
 * a sentence or two, and a tap opens it on a phone, where there is no hover.
 */
export function FieldHelp({ label, help }: { label: string; help: string }) {
  const intl = useIntl()
  return (
    <Popover
      openOnHover
      align="start"
      title={label}
      className="w-72 text-sm leading-relaxed"
      trigger={
        <button
          type="button"
          data-testid="field-help"
          className="-m-2 inline-flex size-8 items-center justify-center rounded-full text-text-muted hover:text-text focus-visible:text-text"
        >
          <CircleHelp aria-hidden="true" className="size-4" />
          <span className="sr-only">{intl.formatMessage({ id: 'field.help' }, { label })}</span>
        </button>
      }
    >
      <p className="text-text-muted">{help}</p>
    </Popover>
  )
}
