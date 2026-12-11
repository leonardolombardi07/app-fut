import { Asterisk, CircleHelp, TriangleAlert } from 'lucide-react'
import { type ComponentProps, useId } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { space, wordJoiner } from '@/lib/punctuation'
import { Popover } from './popover'

export type FieldChrome = {
  label: string
  /** Only for what people must read before filling it in; an explanation goes in `help`. */
  hint?: string
  help?: string
  /** The control itself still needs `required`. */
  required?: boolean
  /** Replaces the hint. */
  error?: string
}

export const control =
  'w-full rounded-xl border border-border bg-surface px-4 text-base text-text placeholder:text-text-muted aria-invalid:border-danger'

/** `labelId` lets a control that is not labelable by `for` point at it. */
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

export function RequiredMark() {
  const intl = useIntl()
  return (
    <>
      {/* The mark stays on the line of the label's last word. */}
      <span aria-hidden="true">{wordJoiner}</span>
      <Asterisk aria-hidden="true" className="mb-1 ml-0.5 inline size-3 text-danger" />
      <span className="sr-only">
        {space}
        {intl.formatMessage({ id: 'field.required' })}
      </span>
    </>
  )
}

/** A card rather than a tooltip: a tap opens it on a phone, where there is no hover. */
export function FieldHelp({ label, help }: { label: string; help: string }) {
  const intl = useIntl()
  return (
    /*
     * On a phone the slot is 32px square, so the 44px target reaches only 6px
     * past it: never into the field under a label (6px or more below it) nor
     * a control beside it.
     */
    <span className="inline-flex shrink-0 items-center justify-center max-md:size-8">
      <Popover
        openOnHover
        align="start"
        title={label}
        className="w-72 text-sm leading-relaxed"
        trigger={
          <button
            type="button"
            data-testid="field-help"
            /* A 44px target on a phone; the negative margin keeps the row as tight as the icon. */
            className="-m-3.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-text-muted hover:text-text focus-visible:text-text md:-m-2 md:size-8"
          >
            <CircleHelp aria-hidden="true" className="size-4" />
            <span className="sr-only">{intl.formatMessage({ id: 'field.help' }, { label })}</span>
          </button>
        }
      >
        <p className="text-text-muted">{help}</p>
      </Popover>
    </span>
  )
}

/**
 * A discreet warning beside a label: something set does not match what it
 * usually follows, and may be on purpose. Read on hover or tap, like `FieldHelp`.
 */
export function FieldWarning({ label, warning }: { label: string; warning: string }) {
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
          data-testid="field-warning"
          /* A 44px target on a phone; the negative margin keeps the row as tight as the icon. */
          className="-m-3.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-warning focus-visible:outline-2 focus-visible:outline-action md:-m-2 md:size-8"
        >
          <TriangleAlert aria-hidden="true" className="size-4" />
          <span className="sr-only">{intl.formatMessage({ id: 'field.warning' }, { label })}</span>
        </button>
      }
    >
      <p className="text-text-muted">{warning}</p>
    </Popover>
  )
}
