import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { FieldHelp } from './field'

/*
 * Colour maths, in this file only: hex as `#rrggbb`, hue in degrees,
 * saturation and value from 0 to 1.
 */

type Hsv = { h: number; s: number; v: number }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function toHex({ h, s, v }: Hsv): string {
  function channel(n: number): string {
    const k = (n + h / 60) % 6
    const amount = v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
    return Math.round(amount * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(5)}${channel(3)}${channel(1)}`
}

function toHsv(hex: string): Hsv {
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const delta = max - Math.min(r, g, b)
  const h =
    delta === 0
      ? 0
      : max === r
        ? 60 * (((g - b) / delta + 6) % 6)
        : max === g
          ? 60 * ((b - r) / delta + 2)
          : 60 * ((r - g) / delta + 4)
  return { h, s: max === 0 ? 0 : delta / max, v: max }
}

/** `#abc`, `abc`, `#AABBCC` and `aabbcc` all read; anything else does not. */
export function readHex(text: string): string | undefined {
  const raw = text.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{6}$/.test(raw)) return `#${raw}`
  if (/^[0-9a-f]{3}$/.test(raw)) return `#${raw.replace(/./g, (c) => c + c)}`
  return undefined
}

/** One channel of rgb: a whole number from 0 to 255. */
function readChannel(text: string): number | undefined {
  if (!/^\d{1,3}$/.test(text)) return undefined
  const channel = Number(text)
  return channel <= 255 ? channel : undefined
}

/**
 * `rgb(26, 43, 60)`, `rgb(26 43 60)`, `26, 43, 60` and `26 43 60` all read,
 * as `#1a2b3c`; anything else does not.
 */
export function readRgb(text: string): string | undefined {
  const inner = text
    .trim()
    .toLowerCase()
    .replace(/^rgb\((.*)\)$/, '$1')
    .trim()
  const parts = inner.split(/[\s,]+/)
  if (parts.length !== 3) return undefined
  const channels = parts.map(readChannel)
  if (channels.some((channel) => channel === undefined)) return undefined
  return `#${channels.map((channel) => (channel ?? 0).toString(16).padStart(2, '0')).join('')}`
}

/** What a person typed, as `#rrggbb`: hex first, then rgb, then a colour's name. */
export function readColour(
  text: string,
  readName: (name: string) => string | undefined,
): string | undefined {
  if (text.trim() === '') return undefined
  return readHex(text) ?? readRgb(text) ?? readName(text)
}

/* Positions and the area's hue come from the value, not from a token: custom properties only. */
function vars(entries: [string, string][]): CSSProperties {
  return Object.fromEntries(entries)
}

export type ColourPreset = { label: string; hex: string }

type Labels = {
  /** The area of shades: "Tom". */
  area: string
  /** "Saturação {s}%, brilho {v}%" for the area's current place. */
  areaValue: (saturation: number, value: number) => string
  hue: string
  /** The field a colour is typed in: "Escreva a cor". */
  typed: string
  /** Behind the field's "?": what it reads. */
  typedHelp: string
  /** Under the field, for text that is no colour. */
  typedInvalid: string
  /** The preview's name, for the colour it read: "Cor lida: #1a2b3c". */
  typedPreview: (hex: string) => string
  presets: string
}

/**
 * A colour picked by hand: a field of shades, a hue slider, a few presets and,
 * under them, the colour typed as hex, rgb or a name, beside a preview of what
 * it reads. Every movement reports the colour as `#rrggbb`; whoever saves it
 * decides when the hand has rested.
 */
export function ColourPicker({
  value,
  onChange,
  presets,
  readName,
  labels,
  defaultText,
}: {
  /** `#rrggbb`. */
  value: string
  /** What the typed field starts with. Default: the value, as hex. */
  defaultText?: string
  onChange: (hex: string) => void
  presets: readonly ColourPreset[]
  /** Turns a colour's name, in the person's language, into hex. */
  readName: (name: string) => string | undefined
  labels: Labels
}) {
  /* Hue survives grey and black, where the hex value no longer carries it. */
  const [hsv, setHsv] = useState(() => toHsv(value))
  /* What is typed stays as typed ("26 43 60"), until the colour changes from elsewhere. */
  const [text, setText] = useState(defaultText ?? value)
  /* The colour this picker last reported: any other value came from outside. */
  const reported = useRef(value)
  const area = useRef<HTMLDivElement>(null)
  const fieldId = useId()

  useEffect(() => {
    if (value === reported.current) return
    reported.current = value
    setHsv(toHsv(value))
    setText(value)
  }, [value])

  function report(hex: string): void {
    reported.current = hex
    onChange(hex)
  }

  function choose(next: Hsv): void {
    setHsv(next)
    const hex = toHex(next)
    setText(hex)
    report(hex)
  }

  function pointAt(clientX: number, clientY: number): void {
    const box = area.current?.getBoundingClientRect()
    if (!box) return
    choose({
      h: hsv.h,
      s: clamp((clientX - box.left) / box.width, 0, 1),
      v: clamp(1 - (clientY - box.top) / box.height, 0, 1),
    })
  }

  function onAreaKey(event: KeyboardEvent<HTMLDivElement>): void {
    const step = event.shiftKey ? 0.1 : 0.02
    const moves: Record<string, Partial<Hsv>> = {
      ArrowLeft: { s: clamp(hsv.s - step, 0, 1) },
      ArrowRight: { s: clamp(hsv.s + step, 0, 1) },
      ArrowDown: { v: clamp(hsv.v - step, 0, 1) },
      ArrowUp: { v: clamp(hsv.v + step, 0, 1) },
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    choose({ ...hsv, ...move })
  }

  const read = readColour(text, readName)
  const invalid = text.trim() !== '' && read === undefined
  const shown = read ?? value

  return (
    <div className="flex w-full flex-col gap-3">
      <div
        ref={area}
        role="slider"
        tabIndex={0}
        aria-label={labels.area}
        aria-valuetext={labels.areaValue(Math.round(hsv.s * 100), Math.round(hsv.v * 100))}
        aria-valuenow={Math.round(hsv.s * 100)}
        data-testid="colour-area"
        className="colour-area relative h-40 w-full cursor-crosshair touch-none rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
        // eslint-disable-next-line no-restricted-syntax
        style={vars([['--picker-hue', String(Math.round(hsv.h))]])}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          pointAt(event.clientX, event.clientY)
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            pointAt(event.clientX, event.clientY)
          }
        }}
        onKeyDown={onAreaKey}
      >
        <span
          aria-hidden="true"
          className="colour-thumb absolute size-5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-on-action shadow-md ring-1 ring-text"
          // eslint-disable-next-line no-restricted-syntax
          style={vars([
            ['left', `${hsv.s * 100}%`],
            ['bottom', `${hsv.v * 100}%`],
            ['backgroundColor', toHex(hsv)],
          ])}
        />
      </div>

      <label className="flex flex-col gap-1 text-sm font-semibold">
        {labels.hue}
        <input
          type="range"
          min={0}
          max={359}
          value={Math.round(hsv.h)}
          data-testid="colour-hue"
          className="hue-track h-4 w-full cursor-pointer appearance-none rounded-full"
          onChange={(event) => {
            choose({ ...hsv, h: Number(event.target.value) })
          }}
        />
      </label>

      <div role="group" aria-label={labels.presets} className="flex flex-wrap gap-2">
        {presets.map((preset) => (
          <button
            key={preset.hex}
            type="button"
            aria-label={preset.label}
            aria-pressed={preset.hex === value}
            data-testid={`colour-preset-${preset.hex.slice(1)}`}
            className={cn(
              'colour-swatch size-9 rounded-full border border-border',
              preset.hex === value && 'ring-2 ring-text ring-offset-2 ring-offset-surface',
            )}
            // eslint-disable-next-line no-restricted-syntax
            style={vars([['backgroundColor', preset.hex]])}
            onClick={() => {
              choose(toHsv(preset.hex))
            }}
          />
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1">
          <label htmlFor={fieldId} className="text-sm font-semibold">
            {labels.typed}
          </label>
          <FieldHelp label={labels.typed} help={labels.typedHelp} />
        </div>
        <div className="flex items-center gap-2">
          <input
            id={fieldId}
            value={text}
            data-testid="colour-typed"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={invalid}
            aria-describedby={invalid ? `${fieldId}-invalid` : undefined}
            className={cn(
              'min-h-11 min-w-0 flex-1 rounded-xl border bg-surface px-3 font-mono',
              invalid ? 'border-danger' : 'border-border',
            )}
            onChange={(event) => {
              setText(event.target.value)
              const hex = readColour(event.target.value, readName)
              if (hex === undefined) return
              setHsv(toHsv(hex))
              report(hex)
            }}
            onBlur={() => {
              /* Text that reads as nothing goes back to the colour in use. */
              if (invalid) setText(value)
            }}
          />
          <span
            role="img"
            aria-label={labels.typedPreview(shown)}
            data-testid="colour-typed-preview"
            className="colour-swatch size-11 shrink-0 rounded-xl border border-border"
            // eslint-disable-next-line no-restricted-syntax
            style={vars([['backgroundColor', shown]])}
          />
        </div>
        {invalid ? (
          <p id={`${fieldId}-invalid`} role="status" className="text-xs text-danger">
            {labels.typedInvalid}
          </p>
        ) : null}
      </div>
    </div>
  )
}
