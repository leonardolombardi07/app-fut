import { Dialog } from '@base-ui/react/dialog'
import { type ReactNode } from 'react'
import { cn } from '@/lib/cn'

type SheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** One line under the title, when the title alone is not enough. */
  description?: string
  /** For what needs two columns on a wide screen. */
  size?: 'base' | 'wide'
  children: ReactNode
}

/**
 * A panel that slides up from the bottom edge, reachable by thumb. From tablet
 * width up it is a centred dialog. It is centred by margins and never by a
 * transform, which would capture anything `fixed` inside it.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  size = 'base',
  children,
}: SheetProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-action opacity-40 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          className={cn(
            'pb-safe fixed inset-x-0 bottom-0 z-50 mx-auto max-h-dvh w-full max-w-md overflow-y-auto rounded-t-3xl border border-border bg-surface px-5 pt-3 text-text transition-transform',
            'max-md:data-ending-style:translate-y-full max-md:data-starting-style:translate-y-full',
            'md:inset-0 md:m-auto md:h-fit md:max-h-11/12 md:rounded-3xl md:px-6 md:pt-6 md:pb-6',
            size === 'wide' ? 'md:max-w-3xl' : 'md:max-w-lg',
          )}
        >
          <span
            aria-hidden="true"
            className="mx-auto mb-4 block h-1 w-10 rounded-full bg-border md:hidden"
          />
          <Dialog.Title className="text-xl font-semibold">{title}</Dialog.Title>
          {description === undefined ? null : (
            <Dialog.Description className="mt-1 text-sm text-text-muted">
              {description}
            </Dialog.Description>
          )}
          <div className="mt-4">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
