import {
  cloneElement,
  useEffect,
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
import { useOpenSide } from '../player-peek'
import { SideView } from '../side-view'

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
        title={title}
        {...(help === undefined ? {} : { titleAside: <FieldHelp label={title} help={help} /> })}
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

/**
 * What a side panel shows, kept current. The panel is drawn by the shell and
 * keeps what it was opened with, so the screen's values reach it through
 * this store: an edit made from it starts from what is on screen, never a
 * stale copy.
 */
type LiveStore<Value> = {
  get: () => Value
  subscribe: (listener: () => void) => () => void
}

function useLiveStore<Value>(value: Value): LiveStore<Value> {
  const [store] = useState(() => {
    let current = value
    const listeners = new Set<() => void>()
    return {
      get() {
        return current
      },
      set(next: Value) {
        current = next
        for (const listener of listeners) listener()
      },
      subscribe(listener: () => void) {
        listeners.add(listener)
        return function unsubscribe() {
          listeners.delete(listener)
        }
      },
    }
  })
  useEffect(() => {
    store.set(value)
  }, [store, value])
  return store
}

/** What a side panel opened from the toolbar reads: its title and body, from the screen's values. */
export type SideContent<Value> = {
  value: Value
  title: (value: Value) => string
  body: (value: Value) => ReactNode
}

function LiveSide<Value>({
  store,
  help,
  testId,
  onClose,
}: {
  store: LiveStore<SideContent<Value>>
  help: string | undefined
  testId: string
  onClose: () => void
}) {
  const { value, title, body } = useSyncExternalStore(store.subscribe, store.get, store.get)
  const shown = title(value)
  return (
    <SideView
      title={shown}
      onClose={onClose}
      testId={testId}
      column
      {...(help === undefined ? {} : { actions: <FieldHelp label={shown} help={help} /> })}
    >
      {body(value)}
    </SideView>
  )
}

/**
 * Opens in the side panel at every width (a sheet on a phone, a column on a
 * desktop), so the board stays in reach while it changes. Outside the
 * signed-in shell there is no panel: it opens at the button.
 */
export function ToolbarSide<Value>({
  trigger,
  content,
  sideKey,
  help,
  testId,
}: {
  /**
   * `null` draws no button, and a panel already open stays current: a team's
   * bulb goes once nothing is left to suggest while its panel says so.
   */
  trigger: ReactElement<{ onClick?: () => void }> | null
  content: SideContent<Value>
  /** Names what is open, so opening another replaces it. */
  sideKey: string
  help?: string
  testId: string
}) {
  const openSide = useOpenSide()
  const store = useLiveStore(content)
  if (trigger === null) return null
  if (openSide === undefined) {
    const { value, title, body } = content
    return (
      <ToolbarPanel
        title={title(value)}
        {...(help === undefined ? {} : { help })}
        testId={testId}
        trigger={trigger}
      >
        {body(value)}
      </ToolbarPanel>
    )
  }
  const open = openSide
  return cloneElement(trigger, {
    onClick() {
      open(sideKey, (close) => (
        <LiveSide store={store} help={help} testId={testId} onClose={close} />
      ))
    },
  })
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
