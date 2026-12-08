import { Combobox as BaseCombobox } from '@base-ui/react/combobox'
import { Check, ChevronsUpDown, Search } from 'lucide-react'
import { type KeyboardEvent, type ReactElement, type ReactNode, useId, useState } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { Chrome, control, type FieldChrome } from './field'

export type ComboboxOption<Value extends string> = {
  value: Value
  label: string
  group?: string
  /** Decorative, so the label must say it all. */
  icon?: ReactNode
  /** Such as an avatar; shown on the field too once chosen. Decorative. */
  media?: ReactNode
  /** Searched like the label. */
  detail?: string
  disabled?: boolean
}

type Section<Value extends string> = { value: string; items: ComboboxOption<Value>[] }

/** Keeps the order of first appearance, so callers decide how groups are sorted. */
function sectionsOf<Value extends string>(
  options: readonly ComboboxOption<Value>[],
): Section<Value>[] {
  const sections = new Map<string, ComboboxOption<Value>[]>()
  for (const option of options) {
    const key = option.group ?? ''
    const items = sections.get(key)
    if (items === undefined) sections.set(key, [option])
    else items.push(option)
  }
  return [...sections].map(([value, items]) => ({ value, items }))
}

/** A group's name finds its options too: "aterro" lists every court there. */
function searchTextOf<Value extends string>(option: ComboboxOption<Value>): string {
  return [option.group, option.label, option.detail].filter((part) => part !== undefined).join(' ')
}

function isTyping(event: KeyboardEvent): boolean {
  return (
    event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey
  )
}

/** Touch users open the list to tap a choice; the keyboard comes only when they tap the search. */
function focusOnOpen(openType: string): boolean {
  return openType !== 'touch'
}

const itemClass =
  'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-base select-none data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-surface-muted md:min-h-9 md:text-sm'

type PickerProps<Value extends string> = {
  options: readonly ComboboxOption<Value>[]
  value: Value | undefined
  onValueChange: (value: Value) => void
  disabled: boolean
  searchLabel: string
  testId: string | undefined
  /** `anchor` matches the field's width. */
  width: 'anchor' | 'menu'
  align: 'start' | 'center' | 'end'
  /** It must pass `onKeyDown` on, so typing on it starts the search. */
  trigger: (onKeyDown: (event: KeyboardEvent) => void) => ReactNode
}

function Picker<Value extends string>({
  options,
  value,
  onValueChange,
  disabled,
  searchLabel,
  testId,
  width,
  align,
  trigger,
}: PickerProps<Value>) {
  const { contains } = BaseCombobox.useFilter()
  const grouped = options.some((option) => option.group !== undefined)
  const items = grouped ? sectionsOf(options) : options
  const selected = options.find((option) => option.value === value) ?? null
  /* Held here so a letter typed on the closed trigger starts the search. */
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  return (
    <BaseCombobox.Root
      items={items}
      value={selected}
      disabled={disabled}
      autoHighlight
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery('')
      }}
      inputValue={query}
      onInputValueChange={setQuery}
      filter={(option: ComboboxOption<Value>, text: string) => contains(option, text, searchTextOf)}
      isItemEqualToValue={(item: ComboboxOption<Value>, current: ComboboxOption<Value>) =>
        item.value === current.value
      }
      onValueChange={(next: ComboboxOption<Value> | null) => {
        if (next !== null && next.value !== value) onValueChange(next.value)
      }}
    >
      {trigger((event) => {
        if (!isTyping(event)) return
        event.preventDefault()
        /* Keys typed before focus reaches the search box still belong to the query. */
        const key = event.key
        setQuery((current) => (open ? current + key : key))
        setOpen(true)
      })}
      <Popup
        grouped={grouped}
        searchLabel={searchLabel}
        testId={testId}
        width={width}
        align={align}
      />
    </BaseCombobox.Root>
  )
}

/** The list, its search box and its sections: the same for one choice or several. */
function Popup<Value extends string>({
  grouped,
  searchLabel,
  testId,
  width,
  align,
}: {
  grouped: boolean
  searchLabel: string
  testId: string | undefined
  width: 'anchor' | 'menu'
  align: 'start' | 'center' | 'end'
}) {
  const intl = useIntl()
  return (
    <BaseCombobox.Portal>
      {/* The room left caps the positioner: on the popup, `md:max-h-96` would replace it. */}
      <BaseCombobox.Positioner
        sideOffset={6}
        align={align}
        collisionPadding={8}
        className="z-50 flex max-h-(--available-height) flex-col outline-none"
      >
        <BaseCombobox.Popup
          initialFocus={focusOnOpen}
          className={cn(
            'flex min-h-0 max-w-dvw flex-col overflow-hidden rounded-xl border border-border bg-surface text-text shadow-lg outline-none md:max-h-96',
            width === 'anchor' ? 'w-(--anchor-width) min-w-64' : 'w-72',
          )}
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-border px-3">
            <Search aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
            <BaseCombobox.Input
              aria-label={intl.formatMessage({ id: 'combobox.search' }, { label: searchLabel })}
              placeholder={intl.formatMessage({ id: 'combobox.search.placeholder' })}
              data-testid={testId === undefined ? undefined : `${testId}-search`}
              className="min-h-11 w-full bg-transparent text-base text-text outline-none placeholder:text-text-muted md:min-h-10 md:text-sm"
            />
          </div>
          <BaseCombobox.Empty className="px-3 py-4 text-sm text-text-muted empty:hidden">
            {intl.formatMessage({ id: 'combobox.empty' })}
          </BaseCombobox.Empty>
          <BaseCombobox.List className="min-h-0 flex-1 scroll-popup overflow-y-auto overscroll-contain p-1 empty:hidden">
            {grouped
              ? (section: Section<Value>) => (
                  <BaseCombobox.Group
                    key={section.value}
                    items={section.items}
                    className="border-t border-border pt-1 first:border-t-0 first:pt-0"
                  >
                    {section.value === '' ? null : (
                      <BaseCombobox.GroupLabel className="px-3 py-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
                        {section.value}
                      </BaseCombobox.GroupLabel>
                    )}
                    <BaseCombobox.Collection>
                      {(option: ComboboxOption<Value>) => (
                        <Item key={option.value} option={option} testId={testId} />
                      )}
                    </BaseCombobox.Collection>
                  </BaseCombobox.Group>
                )
              : (option: ComboboxOption<Value>) => (
                  <Item key={option.value} option={option} testId={testId} />
                )}
          </BaseCombobox.List>
        </BaseCombobox.Popup>
      </BaseCombobox.Positioner>
    </BaseCombobox.Portal>
  )
}

function Item<Value extends string>({
  option,
  testId,
}: {
  option: ComboboxOption<Value>
  testId: string | undefined
}) {
  return (
    <BaseCombobox.Item
      value={option}
      disabled={option.disabled}
      data-testid={testId === undefined ? undefined : `${testId}-${option.value}`}
      className={itemClass}
    >
      {option.icon === undefined ? null : (
        <span aria-hidden="true" className="flex size-4 items-center justify-center">
          {option.icon}
        </span>
      )}
      {option.media === undefined ? null : (
        <span aria-hidden="true" className="flex shrink-0 items-center justify-center">
          {option.media}
        </span>
      )}
      <span className="min-w-0 flex-1">{option.label}</span>
      {option.detail === undefined ? null : (
        <span className="max-w-1/2 min-w-0 truncate text-sm text-text-muted tabular-nums">
          {option.detail}
        </span>
      )}
      <BaseCombobox.ItemIndicator className="flex size-4 items-center justify-center">
        <Check aria-hidden="true" className="size-4" />
      </BaseCombobox.ItemIndicator>
    </BaseCombobox.Item>
  )
}

/** "None" is an option the caller adds with a value of its own, never an empty field. */
export function Combobox<Value extends string>({
  label,
  hint,
  help,
  required = false,
  error,
  options,
  value,
  onValueChange,
  disabled = false,
  placeholder,
  className,
  'data-testid': testId,
}: FieldChrome & {
  options: readonly ComboboxOption<Value>[]
  value: Value | undefined
  onValueChange: (value: Value) => void
  disabled?: boolean
  placeholder?: string
  className?: string
  'data-testid'?: string
}) {
  const id = useId()
  const labelId = `${id}-label`
  const valueId = `${id}-value`
  const described = error !== undefined || hint !== undefined
  const selected = options.find((option) => option.value === value)

  return (
    <Chrome
      id={id}
      labelId={labelId}
      label={label}
      required={required}
      {...(hint === undefined ? {} : { hint })}
      {...(help === undefined ? {} : { help })}
      {...(error === undefined ? {} : { error })}
    >
      <Picker
        options={options}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        searchLabel={label}
        testId={testId}
        width="anchor"
        align="start"
        trigger={(onKeyDown) => (
          <BaseCombobox.Trigger
            id={id}
            aria-labelledby={`${labelId} ${valueId}`}
            aria-invalid={error !== undefined || undefined}
            aria-required={required || undefined}
            aria-describedby={described ? `${id}-message` : undefined}
            data-testid={testId}
            onKeyDown={onKeyDown}
            className={cn(
              control,
              'flex min-h-12 cursor-pointer items-center justify-between gap-2 text-left disabled:cursor-default disabled:opacity-60 data-popup-open:border-action',
              className,
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              {selected?.media === undefined ? null : (
                <span aria-hidden="true" className="flex shrink-0 items-center">
                  {selected.media}
                </span>
              )}
              <span
                id={valueId}
                className={cn('min-w-0 truncate', selected === undefined && 'text-text-muted')}
              >
                {selected?.label ?? placeholder}
              </span>
            </span>
            <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
          </BaseCombobox.Trigger>
        )}
      />
    </Chrome>
  )
}

/** With `value` left `undefined` it is a list of actions: nothing stays checked. */
export function ComboboxMenu<Value extends string>({
  trigger,
  label,
  options,
  value,
  onValueChange,
  align = 'start',
  disabled = false,
  testId,
}: {
  trigger: ReactElement<Record<string, unknown>>
  /** For the search box's name. */
  label: string
  options: readonly ComboboxOption<Value>[]
  value: Value | undefined
  onValueChange: (value: Value) => void
  align?: 'start' | 'center' | 'end'
  disabled?: boolean
  /** Prefixes the search box's and each option's test id. */
  testId?: string
}) {
  return (
    <Picker
      options={options}
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      searchLabel={label}
      testId={testId}
      width="menu"
      align={align}
      trigger={(onKeyDown) => <BaseCombobox.Trigger render={trigger} onKeyDown={onKeyDown} />}
    />
  )
}

/**
 * Several of a list, by autocomplete: the list stays open while choosing, and
 * the field names what is chosen. With nothing chosen it shows `emptyText`,
 * which says what none means (such as "every court").
 */
export function ComboboxMulti<Value extends string>({
  label,
  hint,
  help,
  required = false,
  error,
  options,
  value,
  onValueChange,
  emptyText,
  disabled = false,
  className,
  'data-testid': testId,
}: FieldChrome & {
  options: readonly ComboboxOption<Value>[]
  value: readonly Value[]
  onValueChange: (value: Value[]) => void
  /** What the field says with nothing chosen. */
  emptyText: string
  disabled?: boolean
  className?: string
  'data-testid'?: string
}) {
  const intl = useIntl()
  const id = useId()
  const labelId = `${id}-label`
  const valueId = `${id}-value`
  const described = error !== undefined || hint !== undefined
  const { contains } = BaseCombobox.useFilter()
  const grouped = options.some((option) => option.group !== undefined)
  const items = grouped ? sectionsOf(options) : options
  const selected = options.filter((option) => value.includes(option.value))
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const shown =
    selected.length === 0 ? emptyText : intl.formatList(selected.map((option) => option.label))

  return (
    <Chrome
      id={id}
      labelId={labelId}
      label={label}
      required={required}
      {...(hint === undefined ? {} : { hint })}
      {...(help === undefined ? {} : { help })}
      {...(error === undefined ? {} : { error })}
    >
      <BaseCombobox.Root
        multiple
        items={items}
        value={selected}
        disabled={disabled}
        autoHighlight
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) setQuery('')
        }}
        inputValue={query}
        onInputValueChange={setQuery}
        filter={(option: ComboboxOption<Value>, text: string) =>
          contains(option, text, searchTextOf)
        }
        isItemEqualToValue={(item: ComboboxOption<Value>, current: ComboboxOption<Value>) =>
          item.value === current.value
        }
        onValueChange={(next: ComboboxOption<Value>[]) => {
          /* In the order of the options, whatever order they were picked in. */
          const picked = new Set(next.map((option) => option.value))
          onValueChange(
            options.flatMap((option) => (picked.has(option.value) ? [option.value] : [])),
          )
        }}
      >
        <BaseCombobox.Trigger
          id={id}
          aria-labelledby={`${labelId} ${valueId}`}
          aria-invalid={error !== undefined || undefined}
          aria-required={required || undefined}
          aria-describedby={described ? `${id}-message` : undefined}
          data-testid={testId}
          onKeyDown={(event) => {
            if (!isTyping(event)) return
            event.preventDefault()
            const key = event.key
            setQuery((current) => (open ? current + key : key))
            setOpen(true)
          }}
          className={cn(
            control,
            'flex min-h-12 cursor-pointer items-center justify-between gap-2 text-left disabled:cursor-default disabled:opacity-60 data-popup-open:border-action',
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {selected.length === 1 && selected[0]?.media !== undefined ? (
              <span aria-hidden="true" className="flex shrink-0 items-center">
                {selected[0].media}
              </span>
            ) : null}
            <span id={valueId} className="min-w-0 truncate">
              {shown}
            </span>
          </span>
          <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
        </BaseCombobox.Trigger>
        <Popup grouped={grouped} searchLabel={label} testId={testId} width="anchor" align="start" />
      </BaseCombobox.Root>
    </Chrome>
  )
}
