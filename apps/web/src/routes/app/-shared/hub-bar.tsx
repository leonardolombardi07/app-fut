import { Link } from '@tanstack/react-router'
import { Ellipsis } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'

export type HubBarItem = {
  /** The test id is `bar-` and this. */
  id: string
  label: string
  /** At the bar's size (`hubIconClass`). */
  icon: ReactNode
  link: { to: string; params: Record<string, string> }
  current: boolean
  /** Something to act on (the caixa's status), on the icon's corner. */
  badge?: ReactNode
}

export const hubIconClass = 'size-6 shrink-0'

/** Beside the area's name on a chip in the hub's header, where the hub is wide enough. */
export const chipIconClass = 'hidden size-4 shrink-0 @4xl/hub:block'

/** As a native tab bar: past it, four and "Mais". */
const slots = 5

/** `isolate` keeps its `BarPill` behind its own content and nothing else. */
export const barItemClass =
  'relative isolate flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center text-xs leading-tight font-semibold'

export function barToneClass(active: boolean): string {
  return active ? 'text-on-action' : 'text-text-muted'
}

/**
 * In place of the app's bar (styles.css hides that one while this is on
 * screen), at the same size, so the room screens keep for it (`pb-nav`) holds.
 * "Mais" takes the name and icon of the area open now when it is one of its
 * own, so the place is never lost. It never scrolls sideways: a tab bar that
 * hides tabs off its edge is not one a thumb trusts. Fewer than two areas draw
 * nothing, and the app's bar stays.
 */
export function HubBar({
  label,
  items,
  leave,
}: {
  label: string
  items: readonly HubBarItem[]
  /** "Voltar ao grupo", under a line in "Mais": it is not one of the hub's areas. */
  leave?: { label: string; icon: ReactNode; link: HubBarItem['link'] } | undefined
}) {
  const intl = useIntl()
  const [moreOpen, setMoreOpen] = useState(false)
  if (items.length < 2) return null
  const fits = items.length <= slots
  const shown = fits ? items : items.slice(0, slots - 1)
  const rest = fits ? [] : items.slice(slots - 1)
  const restCurrent = rest.find((item) => item.current)
  const restBadges = rest.flatMap((item) => (item.badge === undefined ? [] : [item.badge]))
  const moreLabel = intl.formatMessage({ id: 'common.more' })

  /*
   * In the page's body, not the hub's box: the hub is a size container,
   * which would hold anything `fixed` inside it to its own box.
   */
  return createPortal(
    <nav
      aria-label={label}
      data-hub-bar=""
      className="pb-bar fixed inset-x-0 bottom-0 z-30 flex w-full border-t border-border bg-surface px-2 md:hidden"
    >
      {shown.map((item) => (
        <Link
          key={item.id}
          {...item.link}
          /* A move between areas is not a step back: the header's arrow and the browser's leave the hub. */
          replace
          /* The router would call Geral current under every area: the hub says which is. */
          activeOptions={{ exact: true }}
          aria-current={item.current ? 'page' : undefined}
          data-testid={`bar-${item.id}`}
          className={cn(barItemClass, barToneClass(item.current))}
        >
          <BarPill active={item.current} />
          <BarGlyph icon={item.icon} badge={item.badge} end={fits && item === shown.at(-1)} />
          <span className="max-w-full truncate">{item.label}</span>
        </Link>
      ))}
      {rest.length === 0 ? null : (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-current={restCurrent === undefined ? undefined : 'true'}
          data-testid="bar-more"
          onClick={() => {
            setMoreOpen(true)
          }}
          className={cn(barItemClass, barToneClass(restCurrent !== undefined))}
        >
          <BarPill active={restCurrent !== undefined} />
          <BarGlyph
            icon={restCurrent?.icon ?? <Ellipsis aria-hidden="true" className={hubIconClass} />}
            /* What waits inside is told on the way in. */
            badge={restBadges.length === 0 ? undefined : restBadges}
            end
          />
          <span className="max-w-full truncate">{restCurrent?.label ?? moreLabel}</span>
          {restCurrent === undefined ? null : <span className="sr-only">{moreLabel}</span>}
        </button>
      )}
      <Sheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        title={moreLabel}
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        testId="bar-more-sheet"
      >
        <ul className="flex flex-col px-3 pb-safe">
          {rest.map((item) => (
            <li key={item.id}>
              <Link
                {...item.link}
                replace
                activeOptions={{ exact: true }}
                aria-current={item.current ? 'page' : undefined}
                data-testid={`bar-more-${item.id}`}
                onClick={() => {
                  setMoreOpen(false)
                }}
                className={cn(
                  'flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold hover:bg-surface-muted',
                  item.current && 'bg-surface-muted',
                )}
              >
                {item.icon}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.badge}
              </Link>
            </li>
          ))}
          {leave === undefined ? null : (
            <li className="mt-1 border-t border-border pt-1">
              {/* A step of its own, not a switch between areas: the browser's back returns here. */}
              <Link
                {...leave.link}
                data-testid="bar-more-leave"
                onClick={() => {
                  setMoreOpen(false)
                }}
                className="flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold hover:bg-surface-muted"
              >
                {leave.icon}
                <span className="min-w-0 flex-1 truncate">{leave.label}</span>
              </Link>
            </li>
          )}
        </ul>
      </Sheet>
    </nav>,
    document.body,
  )
}

/**
 * The last slot sits against the screen's edge: there a wide badge grows
 * inwards, a little higher so it clears the icon, instead of being cut.
 */
export function BarGlyph({
  icon,
  badge,
  end = false,
}: {
  icon: ReactNode
  badge: ReactNode
  end?: boolean
}) {
  return (
    <span className="relative inline-flex">
      {icon}
      {badge === undefined ? null : (
        <span
          className={cn(
            'absolute flex whitespace-nowrap',
            end ? '-top-2.5 -right-5' : '-top-1.5 left-3.5',
          )}
        >
          {badge}
        </span>
      )}
    </span>
  )
}

/**
 * The open tab's fill, shared by the app's bar and the hubs' bars so they
 * cannot drift. Drawn without taking room, so the bar keeps its height
 * (`--nav-bar`). Put it first in an item with `barItemClass`.
 */
export function BarPill({ active, className }: { active: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'absolute inset-0.5 -z-10 rounded-xl transition-colors motion-reduce:transition-none',
        active ? 'bg-action' : 'bg-transparent',
        className,
      )}
    />
  )
}
