import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type TabItem<Value extends string> = {
  value: Value
  label: string
  /** Decorative: the label always says what the tab is. */
  icon?: ReactNode
  testId?: string
}

type TabsProps<Value extends string> = {
  /** Names the set of tabs for assistive technology. */
  label: string
  value: Value
  onValueChange: (value: Value) => void
  items: readonly TabItem<Value>[]
  /** One `TabPanel` per item. */
  children: ReactNode
  className?: string
}

/**
 * Views of one thing, one at a time. The bar scrolls sideways when the tabs do
 * not fit, so a phone never wraps or hides one.
 */
export function Tabs<Value extends string>({
  label,
  value,
  onValueChange,
  items,
  children,
  className,
}: TabsProps<Value>) {
  const list = useRef<HTMLDivElement>(null)
  /* A tab opened from a link may sit past the edge on a phone: bring it into the bar. */
  useLayoutEffect(() => {
    const bar = list.current
    const active = bar?.querySelector<HTMLElement>('[data-active]')
    if (!bar || !active) return
    /* The bar is positioned, so the tab's offset is measured from it. */
    const start = active.offsetLeft
    const end = start + active.offsetWidth
    if (start < bar.scrollLeft) bar.scrollLeft = start
    else if (end > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = end - bar.clientWidth
  }, [value])
  return (
    <BaseTabs.Root
      value={value}
      onValueChange={(next: unknown) => {
        const item = items.find((candidate) => candidate.value === next)
        if (item) onValueChange(item.value)
      }}
      className={cn('flex min-w-0 flex-col', className)}
    >
      <BaseTabs.List
        ref={list}
        aria-label={label}
        className="scroll-strip relative flex min-w-0 gap-1 overflow-x-auto overflow-y-hidden border-b border-border"
      >
        {items.map((item) => (
          <BaseTabs.Tab
            key={item.value}
            value={item.value}
            data-testid={item.testId}
            className={cn(
              'flex min-h-12 shrink-0 cursor-pointer items-center gap-2 border-b-2 border-transparent px-3 text-sm font-semibold whitespace-nowrap text-text-muted uppercase',
              'hover:text-text focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action',
              'data-active:border-action data-active:text-text',
            )}
          >
            {item.icon === undefined ? null : (
              <span aria-hidden="true" className="flex size-4 items-center justify-center">
                {item.icon}
              </span>
            )}
            {item.label}
          </BaseTabs.Tab>
        ))}
      </BaseTabs.List>
      {children}
    </BaseTabs.Root>
  )
}

/** What one tab shows. Only the active one is in the page. */
export function TabPanel({
  value,
  children,
  className,
}: {
  value: string
  children: ReactNode
  className?: string
}) {
  return (
    <BaseTabs.Panel
      value={value}
      className={cn(
        'min-w-0 rounded-sm pt-4 focus-visible:outline-2 focus-visible:outline-action',
        className,
      )}
    >
      {children}
    </BaseTabs.Panel>
  )
}
