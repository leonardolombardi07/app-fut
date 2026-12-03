import { ChevronDown } from 'lucide-react'
import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import { useIntl } from 'react-intl'
import { Menu, MenuRadioGroup, MenuRadioItem } from '@/components/ui/menu'
import { type TabItem } from '@/components/ui/tabs'

/** The screen header's height: what a heading must clear to count as scrolled away. */
const headerHeight = 64

/**
 * Whether the element has gone up under the screen's header. A marker of no
 * height after the screen's heading answers it without listening to every
 * scroll event.
 */
export function useScrolledPast(marker: RefObject<HTMLElement | null>): boolean {
  const [past, setPast] = useState(false)
  useEffect(() => {
    const element = marker.current
    if (element === null) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry === undefined) return
        setPast(!entry.isIntersecting && entry.boundingClientRect.top < headerHeight)
      },
      { rootMargin: `-${String(headerHeight)}px 0px 0px 0px` },
    )
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [marker])
  return past
}

/**
 * What stands in the screen header's place once the tabs have scrolled away:
 * the tab being read, told its own way, and the filters, so neither needs a
 * scroll back up. The heading is also the way to another tab.
 */
export function TabHeader<Tab extends string>({
  tab,
  items,
  onTabChange,
  kicker,
  children,
  filters,
}: {
  tab: Tab
  items: readonly TabItem<Tab>[]
  onTabChange: (tab: Tab) => void
  /** Above the heading in small caps, such as the period. */
  kicker: string
  /** The heading: the tab's name, or what the tab is about (a player, two players). */
  children: ReactNode
  filters: ReactNode
}) {
  const intl = useIntl()
  const current = items.find((item) => item.value === tab)
  return (
    <div
      className="flex min-h-16 w-full items-center gap-3 px-4 py-2 md:gap-6 md:px-8"
      data-testid="stats-tab-header"
    >
      <Menu
        align="start"
        trigger={
          <button
            type="button"
            data-testid="stats-tab-header-switch"
            className="flex min-h-11 max-w-full min-w-0 flex-1 items-center gap-2 md:flex-none rounded-lg px-1 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action md:max-w-1/2"
          >
            {current?.icon === undefined ? null : (
              <span aria-hidden="true" className="hidden shrink-0 text-text-muted sm:flex">
                {current.icon}
              </span>
            )}
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
                {kicker}
              </span>
              <span className="flex min-w-0 items-center gap-2 font-display text-xl leading-tight uppercase">
                {children}
              </span>
            </span>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
          </button>
        }
      >
        <MenuRadioGroup
          value={tab}
          onValueChange={onTabChange}
          heading={intl.formatMessage({ id: 'stats.tabs' })}
        >
          {items.map((item) => (
            <MenuRadioItem key={item.value} value={item.value} icon={item.icon}>
              {item.label}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </Menu>
      {/* The facets where there is room; a phone has its one Filtros button and what is on. */}
      <div className="ml-auto flex max-w-1/2 min-w-0 shrink justify-end overflow-hidden md:max-w-none">
        {filters}
      </div>
    </div>
  )
}
