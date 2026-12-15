import { Dialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import {
  createContext,
  Suspense,
  use,
  useCallback,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/cn'
import { firstField } from '@/lib/first-field'
import { FieldHelp } from './field'
import { onDemand } from '@/lib/on-demand'
import { IconButton } from './icon-button'
import { ToastAnchor } from '@/lib/toast-region'
import { Loading, TitleLoading } from './skeleton'

type SheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** `undefined` while what names it loads: a bar holds its place. */
  title: string | undefined
  kicker?: string
  /** One line, when the title alone is not enough to act. An explanation goes in `help`. */
  description?: string
  help?: string
  /** Before the close button. */
  actions?: ReactNode
  /** A link inside may open its target over it, as the side panel would. */
  openOver?: boolean
  /** `full`: the whole window at every width, for something read at length over a full-screen flow. */
  size?: 'base' | 'wide' | 'full'
  /** `full`: the whole screen on a phone, for filters and view options. */
  phone?: 'sheet' | 'full'
  labels: { close: string }
  /** Left out for a question whose answers are all in the footer. */
  children?: ReactNode
  /** Content that owns the state its actions need renders them with `SheetFooter` instead. */
  footer?: ReactNode
  /**
   * Where focus lands on opening. By default the body's first field, or the
   * close button when it has none; on a phone, not a field that would open
   * the keyboard over text to read first (`firstField`).
   */
  initialFocus?: RefObject<HTMLElement | null>
  testId?: string
}

const Settled = createContext<(() => void) | undefined>(undefined)

/**
 * Mounts a modal from its first opening and drops it once it has finished
 * closing, so the closing animation still plays. A sheet inside that never
 * reports its close keeps it mounted.
 */
export function WhileOpen({ open, children }: { open: boolean; children: ReactNode }) {
  const [state, setState] = useState({ open, mounted: open })
  if (state.open !== open) setState({ open, mounted: state.mounted || open })
  /* Ignored while open again: a nested modal closing says nothing about this one. */
  const settle = useCallback(() => {
    setState((current) => (current.open ? current : { ...current, mounted: false }))
  }, [])
  return state.mounted || open ? <Settled value={settle}>{children}</Settled> : null
}

/** For a modal built on `Dialog.Root` directly, so a `WhileOpen` around it unmounts. */
export function useOpenChangeComplete(): (open: boolean) => void {
  const settle = use(Settled)
  return function onOpenChangeComplete(open) {
    if (!open) settle?.()
  }
}

/**
 * Code loads as a pointer, a finger or focus comes to what opens it (spread
 * `intent` on the trigger), or at the latest when it opens. Declare it once,
 * at module scope.
 */
export function lazySheet<Props extends { open: boolean }>(
  load: () => Promise<ComponentType<Props>>,
) {
  const { Component: Loaded, preload } = onDemand(load)
  function OnDemand(props: Props) {
    return (
      <WhileOpen open={props.open}>
        {/* A sheet slides in over the screen: until its code is here, nothing moves. */}
        <Suspense fallback={null}>
          <Loaded {...props} />
        </Suspense>
      </WhileOpen>
    )
  }
  return {
    Sheet: OnDemand,
    preload,
    intent: { onPointerEnter: preload, onFocus: preload, onTouchStart: preload },
  }
}

const FooterSlot = createContext<HTMLElement | null>(null)

/** A submit button here sits outside the form's markup, so it names the form with `form`. */
export function SheetFooter({ children }: { children: ReactNode }) {
  const slot = use(FooterSlot)
  return slot === null ? null : createPortal(children, slot)
}

/**
 * Placed by insets and margins, never by a transform at rest, which would
 * capture anything `fixed` inside it.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  kicker,
  description,
  help,
  actions,
  openOver = false,
  size = 'base',
  phone = 'sheet',
  labels,
  children,
  footer,
  initialFocus,
  testId,
}: SheetProps) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const body = useRef<HTMLDivElement>(null)
  const onOpenChangeComplete = useOpenChangeComplete()
  return (
    <Dialog.Root
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-action opacity-40 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          data-testid={testId}
          {...(openOver ? { 'data-peek-over': '' } : {})}
          initialFocus={
            initialFocus ??
            ((openedBy) =>
              firstField(body.current, openedBy, { readFirst: description !== undefined }) ?? true)
          }
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-dvh w-full max-w-md flex-col rounded-t-3xl border border-border bg-surface text-text transition-transform',
            'max-md:data-ending-style:translate-y-full max-md:data-starting-style:translate-y-full',
            /* A question answered in its footer alone stays a small dialog in the middle. */
            children === undefined
              ? 'md:inset-0 md:m-auto md:h-fit md:max-h-11/12 md:rounded-3xl'
              : 'md:inset-y-0 md:right-0 md:left-auto md:mx-0 md:h-dvh md:rounded-none md:border-y-0 md:border-r-0 md:data-ending-style:translate-x-full md:data-starting-style:translate-x-full',
            size === 'wide' ? 'md:max-w-3xl' : 'md:max-w-lg',
            (phone === 'full' || size === 'full') &&
              'max-md:top-0 max-md:h-dvh max-md:max-w-none max-md:rounded-none max-md:border-0 max-md:pt-safe',
            size === 'full' && 'md:left-0 md:max-w-none md:border-0',
          )}
        >
          {/* A grip says it can be pulled down; a full screen is closed from its header. */}
          {phone === 'full' || size === 'full' ? null : (
            <span
              aria-hidden="true"
              className="mx-auto mt-3 block h-1 w-10 shrink-0 rounded-full bg-border md:hidden"
            />
          )}
          <div className="gutter-even flex shrink-0 items-start gap-2 pt-2 pr-3 pl-5 md:pt-4 md:pl-6">
            <div className="min-w-0 flex-1 pt-2">
              {kicker === undefined ? null : (
                <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
                  {kicker}
                </p>
              )}
              {help === undefined || title === undefined ? (
                <Dialog.Title className="text-xl font-semibold">
                  {title ?? <TitleLoading />}
                </Dialog.Title>
              ) : (
                <div className="flex items-center gap-1">
                  <Dialog.Title className="min-w-0 text-xl font-semibold">{title}</Dialog.Title>
                  <FieldHelp label={title} help={help} />
                </div>
              )}
              {description === undefined ? null : (
                <Dialog.Description className="mt-1 text-sm text-text-muted">
                  {description}
                </Dialog.Description>
              )}
            </div>
            {actions}
            <IconButton
              label={labels.close}
              data-testid="sheet-close"
              onClick={() => {
                onOpenChange(false)
              }}
            >
              <X aria-hidden="true" />
            </IconButton>
          </div>
          <ToastAnchor />
          {children === undefined ? (
            <div className="h-3 shrink-0" />
          ) : (
            <div
              ref={body}
              className="scroll-even min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-3 md:px-6"
            >
              <FooterSlot value={slot}>
                {/* What the body reads waits inside the sheet: it slides in at the press. */}
                <Suspense fallback={<Loading />}>{children}</Suspense>
              </FooterSlot>
            </div>
          )}
          {/* Empty, it is only the bottom padding: then neither divider nor gap. */}
          <div
            ref={setSlot}
            className={cn(
              'gutter-even pb-safe flex shrink-0 flex-col gap-2 px-5 pt-3 empty:pt-0 md:px-6 md:pb-4',
              children !== undefined && 'border-t border-border empty:border-t-0',
            )}
          >
            {footer}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
