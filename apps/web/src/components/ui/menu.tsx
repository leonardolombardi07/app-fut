import { Menu as BaseMenu } from '@base-ui/react/menu'
import { Check, ChevronRight } from 'lucide-react'
import { type ReactElement, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/**
 * A short list of actions behind one control. Items are real menu items, so
 * arrows, typing the first letter and Escape all work.
 */
export function Menu({
  trigger,
  children,
  align = 'end',
  openOnHover = false,
}: {
  /** The control that opens it. It receives the trigger props. */
  trigger: ReactElement<Record<string, unknown>>
  children: ReactNode
  align?: 'start' | 'center' | 'end'
  /**
   * Also open when a mouse rests on the trigger, after a short delay so passing
   * over it does not. Touch and keyboard still open it by tap or Enter. The
   * menu then stands in for the trigger's tooltip, so turn that one off.
   */
  openOnHover?: boolean
}) {
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger render={trigger} openOnHover={openOnHover} delay={300} closeDelay={150} />
      <BaseMenu.Portal>
        <BaseMenu.Positioner sideOffset={6} align={align} className="z-50">
          <BaseMenu.Popup className="max-h-96 min-w-48 scroll-popup overflow-y-auto rounded-xl border border-border bg-surface p-1 text-text shadow-lg outline-none">
            {children}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  )
}

const itemClass =
  'flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-sm select-none data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-surface-muted md:min-h-9'

export function MenuItem({
  onSelect,
  children,
  icon,
  tone = 'default',
  disabled = false,
  testId,
}: {
  onSelect: () => void
  children: ReactNode
  icon?: ReactNode
  tone?: 'default' | 'danger'
  disabled?: boolean
  testId?: string
}) {
  return (
    <BaseMenu.Item
      onClick={onSelect}
      disabled={disabled}
      data-testid={testId}
      className={cn(itemClass, tone === 'danger' && 'text-danger')}
    >
      {icon === undefined ? null : (
        <span aria-hidden="true" className="flex size-4 items-center justify-center">
          {icon}
        </span>
      )}
      {children}
    </BaseMenu.Item>
  )
}

/** An item that goes somewhere. `link` is the router's link, so it can be opened in a new tab. */
export function MenuLink({
  link,
  children,
  icon,
  testId,
}: {
  link: ReactElement<Record<string, unknown>>
  children: ReactNode
  icon?: ReactNode
  testId?: string
}) {
  return (
    <BaseMenu.LinkItem render={link} closeOnClick data-testid={testId} className={itemClass}>
      {icon === undefined ? null : (
        <span aria-hidden="true" className="flex size-4 items-center justify-center">
          {icon}
        </span>
      )}
      {children}
    </BaseMenu.LinkItem>
  )
}

/**
 * A nested menu behind one item, to keep a long menu short: the item opens it
 * beside the menu (by hover, tap, Enter or the right arrow) and the left arrow
 * comes back. `detail` says what is chosen inside, such as "2 filtros".
 */
export function MenuSubmenu({
  label,
  icon,
  detail,
  children,
  testId,
}: {
  label: ReactNode
  icon?: ReactNode
  detail?: ReactNode
  children: ReactNode
  testId?: string
}) {
  return (
    <BaseMenu.SubmenuRoot>
      <BaseMenu.SubmenuTrigger
        data-testid={testId}
        className={cn(itemClass, 'data-popup-open:bg-surface-muted')}
      >
        {icon === undefined ? null : (
          <span aria-hidden="true" className="flex size-4 items-center justify-center">
            {icon}
          </span>
        )}
        <span className="min-w-0 flex-1">{label}</span>
        {detail === undefined ? null : (
          <span className="shrink-0 text-xs text-text-muted">{detail}</span>
        )}
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
      </BaseMenu.SubmenuTrigger>
      <BaseMenu.Portal>
        <BaseMenu.Positioner sideOffset={4} alignOffset={-4} collisionPadding={8} className="z-50">
          <BaseMenu.Popup className="max-h-96 max-w-dvw min-w-48 scroll-popup overflow-y-auto rounded-xl border border-border bg-surface p-1 text-text shadow-lg outline-none">
            {children}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.SubmenuRoot>
  )
}

/** A line between items that do different kinds of things, such as leaving where the menu is. */
export function MenuSeparator() {
  return <BaseMenu.Separator className="my-1 h-px bg-border" />
}

/** Related items under a heading. */
export function MenuGroup({ heading, children }: { heading: ReactNode; children: ReactNode }) {
  return (
    <BaseMenu.Group className="border-t border-border pt-1 first:border-t-0 first:pt-0">
      <BaseMenu.GroupLabel className="px-3 py-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
        {heading}
      </BaseMenu.GroupLabel>
      {children}
    </BaseMenu.Group>
  )
}

/** A choice of one, such as a view: the chosen item shows a check. */
export function MenuRadioGroup<Value extends string>({
  value,
  onValueChange,
  heading,
  children,
}: {
  value: Value | undefined
  onValueChange: (value: Value) => void
  heading?: ReactNode
  children: ReactNode
}) {
  return (
    <BaseMenu.RadioGroup
      value={value ?? null}
      onValueChange={(next: Value) => {
        onValueChange(next)
      }}
      className="border-t border-border pt-1 first:border-t-0 first:pt-0"
    >
      {heading === undefined ? null : (
        <BaseMenu.GroupLabel className="px-3 py-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
          {heading}
        </BaseMenu.GroupLabel>
      )}
      {children}
    </BaseMenu.RadioGroup>
  )
}

export function MenuRadioItem({
  value,
  children,
  icon,
  testId,
}: {
  value: string
  children: ReactNode
  icon?: ReactNode
  testId?: string
}) {
  return (
    <BaseMenu.RadioItem value={value} closeOnClick data-testid={testId} className={itemClass}>
      {icon === undefined ? null : (
        <span aria-hidden="true" className="flex size-4 items-center justify-center">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">{children}</span>
      <BaseMenu.RadioItemIndicator className="flex size-4 items-center justify-center">
        <Check aria-hidden="true" className="size-4" />
      </BaseMenu.RadioItemIndicator>
    </BaseMenu.RadioItem>
  )
}

/** One of several things that can each be on or off, such as a table's columns. The menu stays open. */
export function MenuCheckboxItem({
  checked,
  onCheckedChange,
  children,
  testId,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  children: ReactNode
  testId?: string
}) {
  return (
    <BaseMenu.CheckboxItem
      checked={checked}
      onCheckedChange={(next: boolean) => {
        onCheckedChange(next)
      }}
      data-testid={testId}
      className={cn(itemClass, 'group')}
    >
      <span className="flex size-4 items-center justify-center rounded border border-border group-data-checked:border-action group-data-checked:bg-action">
        <BaseMenu.CheckboxItemIndicator className="flex items-center justify-center text-on-action">
          <Check aria-hidden="true" className="size-3" strokeWidth={3} />
        </BaseMenu.CheckboxItemIndicator>
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </BaseMenu.CheckboxItem>
  )
}
