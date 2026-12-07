import { readableOn } from '@repo/design-tokens'
import {
  TeamColour,
  maxTeamColours,
  sameColours,
  teamPalette,
  type TeamColours,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { ArrowLeft, ArrowRight, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { ColourPicker, type ColourPreset } from '@/components/ui/colour-picker'
import { IconButton } from '@/components/ui/icon-button'
import { TeamPaint } from '@/components/ui/team-paint'
import { cn } from '@/lib/cn'
import { colourByName } from '@/lib/colour-names'
import { useSettled } from './use-settled'

/* Shirts people ask for beyond the palette new teams start from. */
const extraColours: readonly { name: string; label: MessageKey }[] = [
  { name: 'vinho', label: 'colour.wine' },
  { name: 'celeste', label: 'colour.sky' },
  { name: 'azul marinho', label: 'colour.navy' },
  { name: 'rosa', label: 'colour.pink' },
  { name: 'verde limao', label: 'colour.lime' },
  { name: 'cinza', label: 'colour.grey' },
  { name: 'dourado', label: 'colour.gold' },
  { name: 'turquesa', label: 'colour.turquoise' },
]

/* Primary, secondary, tertiary: one name per place in the list. */
const slotNames = [
  'colours.slot.primary',
  'colours.slot.secondary',
  'colours.slot.tertiary',
] as const

function swap(list: readonly TeamColour[], from: number, to: number): TeamColour[] {
  const next = [...list]
  const [moved] = next.splice(from, 1)
  if (moved !== undefined) next.splice(to, 0, moved)
  return next
}

/**
 * A team's shirts as an ordered list: the first is the one it wears, the
 * others are alternatives for a clash, never worn with it. Pick a place, then
 * its colour; add up to three (or `max`) and move them around. Every change is
 * reported at once, except a drag across the shades, reported once the hand
 * rests so it is one command.
 */
export function ColoursEditor({
  colours,
  base,
  onChange,
  testId,
  max = maxTeamColours,
}: {
  /** As stored. Absent: no colours of its own. */
  colours: readonly TeamColour[] | undefined
  /** What it wears without colours of its own, shown as its primary. */
  base: TeamColour
  onChange: (colours: TeamColours) => void
  testId: string
  /** How many shirts may be listed: one where a single shirt is worn, as in a match. */
  max?: number
}) {
  const intl = useIntl()
  const stored = colours ?? [base]
  const storedKey = stored.join()
  const [live, setLive] = useState<readonly TeamColour[]>(stored)
  /* The newest list, for a drag that settles after a tap changed it. */
  const latest = useRef<readonly TeamColour[]>(stored)
  const [selected, setSelected] = useState(0)
  /* What this editor last sent: someone else's change is anything else. */
  const sent = useRef<readonly TeamColour[]>(stored)
  useEffect(() => {
    const next = storedKey.split(',').map((hex) => TeamColour.parse(hex))
    if (sameColours(next, sent.current)) return
    sent.current = next
    latest.current = next
    setLive(next)
    setSelected((index) => Math.min(index, next.length - 1))
  }, [storedKey])

  function show(next: readonly TeamColour[]): void {
    latest.current = next
    setLive(next)
  }
  function commit(next: readonly TeamColour[]): void {
    const [primary, ...rest] = next
    if (primary === undefined || sameColours(next, sent.current)) return
    sent.current = next
    show(next)
    onChange([primary, ...rest])
  }
  const settle = useSettled(function settled(): void {
    commit(latest.current)
  })

  const current = live[selected] ?? base
  const presets: ColourPreset[] = [
    ...teamPalette.map((entry) => ({
      label: intl.formatMessage({ id: `colour.${entry.name}` }),
      hex: entry.colour,
    })),
    ...extraColours.flatMap(({ name, label }) => {
      const hex = colourByName(name)
      return hex === undefined ? [] : [{ label: intl.formatMessage({ id: label }), hex }]
    }),
  ]

  return (
    <div className="flex flex-col gap-3" data-testid={testId}>
      {max > 1 ? (
        <div
          role="group"
          aria-label={intl.formatMessage({ id: 'colours.list' })}
          className="flex flex-wrap items-start gap-2"
        >
          {live.map((colour, index) => (
            <button
              key={slotNames[index]}
              type="button"
              aria-pressed={index === selected}
              data-testid={`${testId}-slot-${index}`}
              className={cn(
                'flex min-h-11 min-w-16 flex-col items-center gap-1 rounded-xl p-1.5 text-xs font-semibold',
                index === selected ? 'bg-surface-muted ring-2 ring-text' : 'hover:bg-surface-muted',
              )}
              onClick={() => {
                setSelected(index)
              }}
            >
              <TeamPaint colours={[colour]}>
                <span
                  aria-hidden="true"
                  className="size-8 rounded-full border border-border bg-surface painted:bg-team"
                />
              </TeamPaint>
              <FormattedMessage id={slotNames[index] ?? 'colours.slot.tertiary'} />
              <span className="sr-only">{colour}</span>
            </button>
          ))}
          {live.length < max ? (
            <button
              type="button"
              data-testid={`${testId}-add`}
              className="flex min-h-11 min-w-16 flex-col items-center gap-1 rounded-xl p-1.5 text-xs font-semibold text-text-muted hover:bg-surface-muted"
              onClick={() => {
                const primary = live[0] ?? base
                commit([...live, TeamColour.parse(readableOn(primary))])
                setSelected(live.length)
              }}
            >
              <span
                aria-hidden="true"
                className="flex size-8 items-center justify-center rounded-full border border-dashed border-border"
              >
                <Plus className="size-4" />
              </span>
              <FormattedMessage id="colours.add" />
            </button>
          ) : null}
        </div>
      ) : null}

      {max > 1 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="colours.hint" />
        </p>
      ) : null}

      {live.length > 1 ? (
        <div className="flex items-center gap-1">
          <IconButton
            label={intl.formatMessage({ id: 'colours.earlier' })}
            disabled={selected === 0}
            data-testid={`${testId}-earlier`}
            onClick={() => {
              commit(swap(live, selected, selected - 1))
              setSelected(selected - 1)
            }}
          >
            <ArrowLeft aria-hidden="true" />
          </IconButton>
          <IconButton
            label={intl.formatMessage({ id: 'colours.later' })}
            disabled={selected === live.length - 1}
            data-testid={`${testId}-later`}
            onClick={() => {
              commit(swap(live, selected, selected + 1))
              setSelected(selected + 1)
            }}
          >
            <ArrowRight aria-hidden="true" />
          </IconButton>
          <IconButton
            label={intl.formatMessage({ id: 'colours.remove' })}
            data-testid={`${testId}-remove`}
            onClick={() => {
              commit(live.filter((_, index) => index !== selected))
              setSelected(Math.max(0, selected - 1))
            }}
          >
            <Trash2 aria-hidden="true" />
          </IconButton>
        </div>
      ) : null}

      <ColourPicker
        /* One picker per place, so its hue starts from that colour. */
        key={selected}
        value={current}
        onChange={(hex) => {
          const colour = TeamColour.parse(hex)
          const next = live.map((value, index) => (index === selected ? colour : value))
          show(next)
          settle(undefined)
        }}
        presets={presets}
        readName={colourByName}
        labels={{
          area: intl.formatMessage({ id: 'colour.area' }),
          areaValue: (saturation, value) =>
            intl.formatMessage({ id: 'colour.area.value' }, { saturation, value }),
          hue: intl.formatMessage({ id: 'colour.hue' }),
          typed: intl.formatMessage({ id: 'colour.typed' }),
          typedHelp: intl.formatMessage({ id: 'colour.typed.help' }),
          typedInvalid: intl.formatMessage({ id: 'colour.typed.invalid' }),
          typedPreview: (colour) => intl.formatMessage({ id: 'colour.typed.preview' }, { colour }),
          presets: intl.formatMessage({ id: 'colour.presets' }),
        }}
      />
    </div>
  )
}

/**
 * A team's colours as everywhere a team is painted: the ordered shirts of
 * `ColoursEditor`, and a way back to no colours of its own. The board, its
 * team pages and the new championship's teams all use this one control.
 */
export function TeamColoursField({
  colours,
  base,
  onChange,
  testId,
}: {
  /** As stored. Absent: no colours of its own. */
  colours: readonly TeamColour[] | undefined
  /** What it wears without colours of its own. */
  base: TeamColour
  /** The new colours, or none of its own. */
  onChange: (colours: TeamColours | undefined) => void
  testId: string
}) {
  return (
    <div className="flex flex-col gap-3">
      <ColoursEditor colours={colours} base={base} testId={testId} onChange={onChange} />
      {colours === undefined ? null : (
        <Button
          variant="ghost"
          size="sm"
          data-testid="colour-clear"
          onClick={() => {
            onChange(undefined)
          }}
        >
          <FormattedMessage id="board.team.noColours" />
        </Button>
      )}
    </div>
  )
}
