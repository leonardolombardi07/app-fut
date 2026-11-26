import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'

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
  hex: string
  name: string
  /** Under the name field, for a name nobody knows. */
  unknownName: string
  presets: string
}

/**
 * A colour picked by hand: a field of shades, a hue slider, a few presets and
 * the colour written as hex or by name. Every movement reports the colour;
 * whoever saves it decides when the hand has rested.
 */
export function ColourPicker({
  value,
  onChange,
  presets,
  readName,
  labels,
}: {
  /** `#rrggbb`. */
  value: string
  onChange: (hex: string) => void
  presets: readonly ColourPreset[]
  /** Turns a colour's name, in the person's language, into hex. */
  readName: (name: string) => string | undefined
  labels: Labels
}) {
  /* Hue survives grey and black, where the hex value no longer carries it. */
  const [hsv, setHsv] = useState(() => toHsv(value))
  const [hexText, setHexText] = useState(value)
  const [name, setName] = useState('')
  const area = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (toHex(hsv) === value) return
    setHsv(toHsv(value))
    setHexText(value)
  }, [value, hsv])

  function choose(next: Hsv): void {
    setHsv(next)
    const hex = toHex(next)
    setHexText(hex)
    onChange(hex)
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

  const unknown = name.trim() !== '' && readName(name) === undefined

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

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {labels.hex}
          <input
            value={hexText}
            data-testid="colour-hex"
            spellCheck={false}
            className="min-h-11 rounded-xl border border-border bg-surface px-3 font-mono font-normal"
            onChange={(event) => {
              setHexText(event.target.value)
              const hex = readHex(event.target.value)
              if (hex) {
                setHsv(toHsv(hex))
                onChange(hex)
              }
            }}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {labels.name}
          <input
            value={name}
            data-testid="colour-name"
            aria-invalid={unknown}
            className="min-h-11 rounded-xl border border-border bg-surface px-3 font-normal"
            onChange={(event) => {
              setName(event.target.value)
              const hex = readName(event.target.value)
              if (hex) choose(toHsv(hex))
            }}
          />
          {unknown ? (
            <span role="status" className="text-xs font-normal text-text-muted">
              {labels.unknownName}
            </span>
          ) : null}
        </label>
      </div>
    </div>
  )
}
