import { GroupColour, GroupIcon, teamPalette } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Ban, Palette } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { ColourPicker, type ColourPreset } from '@/components/ui/colour-picker'
import { FieldHelp } from '@/components/ui/field'
import { Popover } from '@/components/ui/popover'
import { cn } from '@/lib/cn'
import { colourByName } from '@/lib/colour-names'
import { GroupPaint, groupIcons } from '../../-shared/group-mark'
import { useSettled } from '../../-shared/use-settled'

/*
 * How a group picks its look, when it is created and in its settings. The
 * pickers only report a choice: the screen decides whether it is saved now.
 */

/* Colours people often pick for a group, past the team palette. */
const extraColours: readonly { name: string; label: MessageKey }[] = [
  { name: 'vinho', label: 'colour.wine' },
  { name: 'azul marinho', label: 'colour.navy' },
  { name: 'celeste', label: 'colour.sky' },
  { name: 'turquesa', label: 'colour.turquoise' },
  { name: 'dourado', label: 'colour.gold' },
  { name: 'cinza', label: 'colour.grey' },
]

/* The team palette as header colours. A token that is not plain hex is left out rather than thrown. */
const swatches = teamPalette.flatMap((entry) => {
  const hex = GroupColour.safeParse(entry.colour)
  return hex.success ? [{ name: entry.name, hex: hex.data }] : []
})
const fallbackColour = swatches[0]?.hex

const swatch = 'size-11 shrink-0 rounded-full border border-border'
const picked = 'ring-2 ring-text ring-offset-2 ring-offset-surface'

/** The group's icon, or its initial. */
export function IconPicker({
  name,
  value,
  onChange,
  disabled = false,
  legend = 'shown',
}: {
  /** The group's name, for the initial. */
  name: string
  /** `undefined`: none pressed, as a picture stands for the group instead. */
  value: GroupIcon | null | undefined
  onChange: (icon: GroupIcon | null) => void
  disabled?: boolean
  /** `hidden` when what holds the picker already says it is the icon. */
  legend?: 'shown' | 'hidden'
}) {
  const intl = useIntl()
  return (
    <fieldset className="flex min-w-0 flex-col gap-2" disabled={disabled}>
      <legend className={cn('mb-2 text-sm font-semibold', legend === 'hidden' && 'sr-only')}>
        <FormattedMessage id="settings.identity.icon" />
      </legend>
      <div className="grid grid-cols-6 gap-2 sm:grid-cols-7 xl:grid-cols-11">
        <IconChoice
          label={intl.formatMessage({ id: 'settings.identity.icon.initial' })}
          pressed={value === null}
          testId="group-icon-initial"
          onPress={() => {
            onChange(null)
          }}
        >
          <span className="font-display text-lg uppercase">{name.trim().charAt(0)}</span>
        </IconChoice>
        {GroupIcon.options.map((icon) => {
          const Icon = groupIcons[icon]
          return (
            <IconChoice
              key={icon}
              label={intl.formatMessage({ id: `group.icon.${icon}` })}
              pressed={value === icon}
              testId={`group-icon-${icon}`}
              onPress={() => {
                onChange(icon)
              }}
            >
              <Icon aria-hidden="true" className="size-5" />
            </IconChoice>
          )
        })}
      </div>
    </fieldset>
  )
}

/** The colour of the group's mark, or none. Never the chrome's: every group has the same header. */
export function GroupColourPicker({
  value,
  onChange,
  disabled = false,
}: {
  value: GroupColour | null
  onChange: (colour: GroupColour | null) => void
  disabled?: boolean
}) {
  const intl = useIntl()
  /* Names the group by the legend's words alone, not the "?" inside it. */
  const legendId = useId()
  return (
    <fieldset
      aria-labelledby={legendId}
      className="flex min-w-0 flex-col gap-2"
      disabled={disabled}
    >
      <legend className="mb-2 flex items-center gap-1 text-sm font-semibold">
        <span id={legendId}>
          <FormattedMessage id="settings.identity.colour" />
        </span>
        <FieldHelp
          label={intl.formatMessage({ id: 'settings.identity.colour' })}
          help={intl.formatMessage({ id: 'settings.identity.colour.hint' })}
        />
      </legend>
      {/* One row that scrolls sideways on a phone, and wraps where there is room. */}
      <div className="scroll-strip -mx-1 flex gap-2 overflow-x-auto px-1 py-1 sm:flex-wrap sm:overflow-visible">
        <button
          type="button"
          aria-pressed={value === null}
          data-testid="group-colour-none"
          className={cn(
            swatch,
            'inline-flex items-center justify-center bg-surface text-text-muted',
            value === null && picked,
          )}
          onClick={() => {
            onChange(null)
          }}
        >
          <Ban aria-hidden="true" className="size-5" />
          <span className="sr-only">
            <FormattedMessage id="settings.identity.colour.none" />
          </span>
        </button>
        {swatches.map(({ name, hex }) => (
          <Swatch
            key={name}
            hex={hex}
            label={intl.formatMessage({ id: `colour.${name}` })}
            current={value}
            testId={`group-colour-${name}`}
            onPick={onChange}
          />
        ))}
        <CustomColour current={value} onPick={onChange} />
      </div>
    </fieldset>
  )
}

function IconChoice({
  label,
  pressed,
  testId,
  onPress,
  children,
}: {
  label: string
  pressed: boolean
  testId: string
  onPress: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-testid={testId}
      className={cn(
        'inline-flex aspect-square min-h-11 items-center justify-center rounded-xl border',
        'transition-transform active:scale-95 disabled:opacity-50',
        pressed ? 'border-text bg-surface-muted' : 'border-border hover:bg-surface-muted',
      )}
      onClick={onPress}
    >
      {children}
      <span className="sr-only">{label}</span>
    </button>
  )
}

/** A colour to tap. Painted with its own hex: it is data, as a team's picked colour is. */
function Swatch({
  hex,
  label,
  current,
  testId,
  onPick,
}: {
  hex: GroupColour
  label: string
  current: GroupColour | null
  testId: string
  onPick: (colour: GroupColour) => void
}) {
  return (
    <GroupPaint colour={hex} className="contents">
      <button
        type="button"
        aria-pressed={current === hex}
        data-testid={testId}
        className={cn(swatch, 'bg-surface', current === hex && picked)}
        onClick={() => {
          onPick(hex)
        }}
      >
        <span className="sr-only">{label}</span>
      </button>
    </GroupPaint>
  )
}

/** Any colour, by hand. Reported once the hand rests, so one drag is one command. */
function CustomColour({
  current,
  onPick,
}: {
  current: GroupColour | null
  onPick: (colour: GroupColour) => void
}) {
  const intl = useIntl()
  const stored: string = current ?? fallbackColour ?? teamPalette[2].colour
  const [live, setLive] = useState<string>(stored)
  /* What this picker last reported: someone else's change is anything else. */
  const sent = useRef<string>(stored)
  useEffect(() => {
    if (stored === sent.current) return
    sent.current = stored
    setLive(stored)
  }, [stored])
  const settle = useSettled((hex: string) => {
    sent.current = hex
    onPick(GroupColour.parse(hex))
  })
  const presets: ColourPreset[] = extraColours.flatMap(({ name, label }) => {
    const hex = colourByName(name)
    return hex === undefined ? [] : [{ label: intl.formatMessage({ id: label }), hex }]
  })
  const own = current !== null && !swatches.some(({ hex }) => hex === current)
  const label = intl.formatMessage({ id: 'settings.identity.colour.custom' })

  return (
    <Popover
      title={label}
      align="start"
      trigger={
        <Button
          type="button"
          variant="secondary"
          data-testid="group-colour-custom"
          className={cn('min-h-11 shrink-0', own && picked)}
          aria-pressed={own}
        >
          <Palette aria-hidden="true" className="size-5" />
          {label}
        </Button>
      }
    >
      <ColourPicker
        value={live}
        onChange={(hex) => {
          setLive(hex)
          settle(hex)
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
    </Popover>
  )
}
