import { PreviewCard } from '@base-ui/react/preview-card'
import { cn } from '@/lib/cn'
import { Suspense, type ReactElement, type ReactNode } from 'react'

/** Milliseconds: a pointer passing over the rail, or on its way to a click, opens nothing. */
const openDelay = 700
const closeDelay = 200

/**
 * A card beside a rail item while the pointer rests on it: a shortcut into
 * the area (its latest items, its tabs), never the only way there, since the
 * item itself still leads to the full screen. Its content is a function and
 * mounts only while the card is open, so nothing is read for a card nobody
 * asked for. Not on phones: the bar has no hover.
 */
export function NavPreview({
  title,
  content,
  wide = false,
  children,
}: {
  /** Heads the card: the area's name, which the closed rail shows nowhere else. */
  title: string
  content: () => ReactNode
  /** Room for rows with their own links, such as the latest peladas. */
  wide?: boolean
  /** The rail item's link. It receives the trigger props. */
  children: ReactElement<Record<string, unknown>>
}) {
  return (
    <PreviewCard.Root>
      <PreviewCard.Trigger render={children} delay={openDelay} closeDelay={closeDelay} />
      <PreviewCard.Portal>
        {/* Hidden below the rail's width: a mouse on a narrow window hovers the bar, which has no side to open to. */}
        <PreviewCard.Positioner
          side="right"
          align="start"
          sideOffset={12}
          className="z-50 hidden md:block"
        >
          <PreviewCard.Popup
            data-testid="nav-preview"
            className={cn(
              'max-w-dvw rounded-xl border border-border bg-surface p-2 text-text shadow-lg outline-none',
              wide ? 'w-96' : 'w-80',
            )}
          >
            <p className="px-2 pt-1 pb-2 text-sm font-semibold">{title}</p>
            {/* A card whose content loads on first open holds its place meanwhile. */}
            <Suspense
              fallback={
                <div className="mx-2 mb-2 h-24 animate-pulse rounded-lg bg-surface-muted" />
              }
            >
              {content()}
            </Suspense>
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  )
}
