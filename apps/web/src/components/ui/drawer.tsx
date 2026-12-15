import { Dialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { Suspense, useRef, useState, type ReactNode, type RefObject } from 'react'
import { cn } from '@/lib/cn'
import { firstField } from '@/lib/first-field'
import { FieldHelp } from './field'
import { IconButton } from './icon-button'
import { useOpenChangeComplete } from './sheet'
import { Loading } from './skeleton'
import { ToastAnchor } from '@/lib/toast-region'

/*
 * Modal. Unlike `SidePanel` (details beside a list that stays usable), a
 * drawer is for one task that has to be finished or dropped.
 */

const widths = {
  base: 'md:max-w-xl',
  /** Two columns from desktop width. */
  wide: 'md:max-w-2xl lg:max-w-5xl',
} as const

/**
 * Give it as the `key` of whatever holds the form, so every opening starts
 * from fresh defaults while closing still animates.
 */
export function useOpenKey(open: boolean): number {
  const [state, setState] = useState({ open, key: 0 })
  if (state.open !== open) setState({ open, key: open ? state.key + 1 : state.key })
  return open === state.open ? state.key : state.key + 1
}

type DrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** One line, when the title alone is not enough to act. An explanation goes in `help`. */
  description?: string
  help?: string
  size?: keyof typeof widths
  labels: { close: string }
  children: ReactNode
  /** Pinned below the scrolling body. */
  footer?: ReactNode
  /** Where focus lands on opening, when not the body's first field (`firstField`), else the close button. */
  initialFocus?: RefObject<HTMLElement | null>
  testId?: string
}

export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  help,
  size = 'base',
  labels,
  children,
  footer,
  initialFocus,
  testId,
}: DrawerProps) {
  const onOpenChangeComplete = useOpenChangeComplete()
  const body = useRef<HTMLDivElement>(null)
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
          initialFocus={
            initialFocus ??
            ((openedBy) =>
              firstField(body.current, openedBy, { readFirst: description !== undefined }) ?? true)
          }
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex h-dvh w-full flex-col bg-surface text-text transition-transform',
            'max-md:data-ending-style:translate-y-full max-md:data-starting-style:translate-y-full',
            'md:inset-y-0 md:right-0 md:left-auto md:border-l md:border-border',
            'md:data-ending-style:translate-x-full md:data-starting-style:translate-x-full',
            widths[size],
          )}
        >
          <div className="gutter-even flex min-h-16 shrink-0 items-center gap-2 border-b border-border pr-2 pl-5">
            <div className="min-w-0 flex-1 py-2">
              {help === undefined ? (
                <Dialog.Title className="truncate text-lg font-semibold">{title}</Dialog.Title>
              ) : (
                <div className="flex items-center gap-1">
                  <Dialog.Title className="min-w-0 truncate text-lg font-semibold">
                    {title}
                  </Dialog.Title>
                  <FieldHelp label={title} help={help} />
                </div>
              )}
              {description === undefined ? null : (
                <Dialog.Description className="text-sm text-text-muted">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <IconButton
              label={labels.close}
              data-testid="drawer-close"
              onClick={() => {
                onOpenChange(false)
              }}
            >
              <X aria-hidden="true" />
            </IconButton>
          </div>
          <ToastAnchor />
          <div
            ref={body}
            className="scroll-even flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5"
          >
            {/* What the body reads waits inside the drawer: it slides in at the press. */}
            <Suspense fallback={<Loading />}>{children}</Suspense>
          </div>
          {footer === undefined ? null : (
            <div className="gutter-even pb-safe shrink-0 border-t border-border px-5 pt-3">
              {footer}
            </div>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
