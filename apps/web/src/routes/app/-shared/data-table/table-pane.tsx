import { Dialog } from '@base-ui/react/dialog'
import { type ReactNode } from 'react'
import { peekOver } from '../peek-over'

/**
 * Where a people table lives: one pane as tall as the room below the screen
 * header, so the toolbar stays on top and the rows scroll under the column
 * headers. A table that scrolls sideways is its own scroller, so its headers
 * cannot stick to the page.
 *
 * Full screen is a dialog over the page, not the browser's full screen API:
 * menus and sheets mount on the page body and would vanish behind an element
 * in full screen, and iPhones do not offer it. Sheets render inside it, so
 * they stack on top and Escape closes the top one first.
 */
export function TablePane({
  fullscreen,
  onFullscreenChange,
  caption,
  testId,
  children,
}: {
  fullscreen: boolean
  onFullscreenChange: (fullscreen: boolean) => void
  /** Names the dialog in full screen. */
  caption: string
  /** `<testId>-pane`, and `<testId>-fullscreen-view` in full screen. */
  testId: string
  children: ReactNode
}) {
  return fullscreen ? (
    <Dialog.Root open onOpenChange={onFullscreenChange}>
      <Dialog.Portal>
        <Dialog.Popup
          {...peekOver}
          className="pt-safe pb-safe fixed inset-0 z-30 flex flex-col gap-3 bg-surface px-4 pt-4 text-text md:px-6"
          data-testid={`${testId}-fullscreen-view`}
        >
          <Dialog.Title className="sr-only">{caption}</Dialog.Title>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  ) : (
    /* The screen's last thing: on a phone it runs down to the bottom bar (`pb-nav`). */
    <div className="max-h-pane flex flex-col gap-3" data-flush-end data-testid={`${testId}-pane`}>
      {children}
    </div>
  )
}
