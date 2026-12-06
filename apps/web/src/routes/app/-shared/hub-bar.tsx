import { Link } from '@tanstack/react-router'
import { Ellipsis } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'

/** One of a hub's areas, as its bottom bar shows it. */
export type HubBarItem = {
  /** Unique in the hub; the test id is `bar-` and this. */
  id: string
  label: string
  /** The icon the app uses for the area elsewhere, at the bar's size (`hubIconClass`). */
  icon: ReactNode
  /** The area's route, as the hub's own tabs name it, and the hub's id for it. */
  link: { to: string; params: Record<string, string> }
  current: boolean
  /** Something to act on (the caixa's status), on the icon's corner. */
  badge?: ReactNode
}

/** An area's icon in the phone's bar. */
export const hubIconClass = 'size-6 shrink-0'

/**
 * The same icon beside the area's name on a chip in the hub's header, where
 * the hub is wide enough for the chips to stay on one row with it.
 */
export const chipIconClass = 'hidden size-4 shrink-0 @4xl/hub:block'

/** The most a phone's bar holds side by side, as a native tab bar: past it, four and "Mais". */
const slots = 5

/**
 * A bottom bar's item: a whole slot of the bar, at least a finger's 44px.
 * `isolate` keeps its `BarPill` behind its own content and nothing else.
 */
export const barItemClass =
  'relative isolate flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center text-xs leading-tight font-semibold'

/** A bottom bar item's ink: on the fill while its tab is open (`BarPill`), quiet otherwise. */
export function barToneClass(active: boolean): string {
  return active ? 'text-on-action' : 'text-text-muted'
}

/**
 * A pelada's or a championship's areas as the phone's bottom bar, in place of
 * the app's (styles.css hides that one while this is on screen). The same
 * size as the app's bar, so the room screens keep for it (`pb-nav`) holds.
 * Up to five areas side by side; more, and the fifth slot is "Mais", a bottom
 * sheet with the rest, which takes the name and icon of the area open now when
 * it is one of them, so the place is never lost. Sideways scrolling was
 * rejected: a tab bar that hides tabs off its edge is not one a thumb trusts.
 * Fewer than two areas draw nothing, and the app's bar stays.
 */
export function HubBar({
  label,
  items,
  leave,
}: {
  label: string
  items: readonly HubBarItem[]
  /**
   * The way out to what the hub belongs to ("Voltar ao grupo"), last in
   * "Mais" under a line: it is not one of the hub's areas (C12.25).
   */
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
            /* What waits inside is told on the way in: the caixa's badge rides on "Mais". */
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
 * A bottom bar's icon, with a badge on its corner when there is one. The last
 * slot sits against the screen's edge: there a wide badge ("R$ 270") grows
 * inwards, a little higher so it clears the icon, instead of being cut by the
 * edge.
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
 * What says which tab of a bottom bar is open, at a glance: one fill behind
 * the whole item, icon and name together, in the action's colour (black,
 * white at night), as GitHub's and Instagram's tab bars do (C15.1). The one
 * style of the app's bar and the hubs' bars, so they cannot drift. Drawn
 * inside the item without taking room, so the bar keeps its height
 * (`--nav-bar`). Put it first in an item with `barItemClass`, whose ink is
 * `barToneClass`.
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
