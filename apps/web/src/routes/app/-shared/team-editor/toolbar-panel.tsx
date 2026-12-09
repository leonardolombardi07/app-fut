import {
  cloneElement,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from 'react'
import { useIntl } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { Popover } from '@/components/ui/popover'
import { Sheet } from '@/components/ui/sheet'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'

const wide = '(min-width: 48rem)'

function subscribe(listener: () => void): () => void {
  const media = window.matchMedia(wide)
  media.addEventListener('change', listener)
  return function unsubscribe() {
    media.removeEventListener('change', listener)
  }
}

function isWide(): boolean {
  return window.matchMedia(wide).matches
}

function onServer(): boolean {
  return true
}

/** Beside the button on a desktop, so the board stays in sight while it changes; a sheet on a phone. */
export function ToolbarPanel({
  trigger,
  title,
  help,
  children,
  footer,
  testId,
}: {
  trigger: ReactElement<{ onClick?: () => void }>
  title: string
  help?: string
  children: ReactNode
  /** On a phone, actions that stay in view under the body. */
  footer?: ReactNode
  testId: string
}) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  const desktop = useSyncExternalStore(subscribe, isWide, onServer)

  if (desktop) {
    return (
      <Popover
        title={
          help === undefined ? (
            title
          ) : (
            <span className="flex items-center gap-1">
              {title}
              <FieldHelp label={title} help={help} />
            </span>
          )
        }
        trigger={trigger}
        open={open}
        onOpenChange={setOpen}
        className="max-h-128 w-96"
      >
        <div data-testid={testId} className="flex flex-col gap-4">
          {children}
          {footer === undefined ? null : (
            <div className="flex justify-end gap-2 border-t border-border pt-3">{footer}</div>
          )}
        </div>
      </Popover>
    )
  }
  return (
    <>
      {cloneElement(trigger, {
        onClick() {
          setOpen(true)
        },
      })}
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={title}
        {...(help === undefined ? {} : { help })}
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        testId={testId}
        {...(footer === undefined ? {} : { footer })}
      >
        <div className="flex flex-col gap-4">{children}</div>
      </Sheet>
    </>
  )
}

/** An icon button with a small count over its corner. Its name says the count in words. */
export function ToolbarButton({
  label,
  icon,
  count,
  countText,
  tone = 'default',
  mark,
  testId,
  ...props
}: Omit<ComponentProps<'button'>, 'aria-label' | 'children'> & {
  label: string
  icon: ReactNode
  count: number
  countText: string
  tone?: 'default' | 'warning' | 'danger'
  /** Shown over the corner when there is nothing to count. */
  mark?: ReactNode
  testId: string
}) {
  return (
    <Tooltip label={label}>
      <button
        type="button"
        data-testid={testId}
        className={cn(
          'relative inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-muted md:size-10',
          count > 0 && tone === 'default' && 'bg-surface-muted',
        )}
        {...props}
      >
        {icon}
        <span className="sr-only">
          {label}
          {count === 0 ? null : (
            <>
              {space}
              {countText}
            </>
          )}
        </span>
        {count === 0 ? (
          mark
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              'absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border px-1 text-xs font-bold',
              tone === 'danger'
                ? 'border-danger bg-surface text-danger'
                : tone === 'warning'
                  ? 'border-warning bg-surface text-warning'
                  : 'border-action bg-action text-on-action',
            )}
          >
            {count}
          </span>
        )}
      </button>
    </Tooltip>
  )
}
