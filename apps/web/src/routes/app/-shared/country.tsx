import { countryCodes, CountryCode } from '@repo/domain'
import { useMemo, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'

/** One band of a flag: where it is on a 30 by 20 field, and its colour. */
function band(x: number, y: number, width: number, height: number, fill: string): ReactNode {
  return <rect key={`${x}:${y}`} x={x} y={y} width={width} height={height} className={fill} />
}

/** Three equal bands, upright. */
function upright(a: string, b: string, c: string): ReactNode {
  return [band(0, 0, 10, 20, a), band(10, 0, 10, 20, b), band(20, 0, 10, 20, c)]
}

/** Bands across, as tall as their share of `heights`. */
function across(...rows: readonly [height: number, fill: string][]): ReactNode {
  let y = 0
  return rows.map(([height, fill]) => {
    const row = band(0, y, 30, height, fill)
    y += height
    return row
  })
}

const green = 'fill-kit-green'
const yellow = 'fill-kit-yellow'
const blue = 'fill-kit-blue'
const red = 'fill-kit-red'
const white = 'fill-kit-white'
const black = 'fill-kit-black'
const orange = 'fill-kit-orange'
const sky = 'fill-flag-sky'

/*
 * Flag emoji do not render on Windows, so the flags people here are likeliest
 * to need are drawn, simplified. The code is always written beside them, and
 * is all that the other countries show.
 */
const flags: Partial<Record<string, ReactNode>> = {
  BR: (
    <>
      {band(0, 0, 30, 20, green)}
      <path d="M15 2 28 10 15 18 2 10Z" className={yellow} />
      <circle cx="15" cy="10" r="4.4" className={blue} />
    </>
  ),
  AR: (
    <>
      {across([6.7, sky], [6.6, white], [6.7, sky])}
      <circle cx="15" cy="10" r="2.2" className={yellow} />
    </>
  ),
  PT: (
    <>
      {band(0, 0, 12, 20, green)}
      {band(12, 0, 18, 20, red)}
      <circle cx="12" cy="10" r="3.5" className={yellow} />
    </>
  ),
  CL: (
    <>
      {band(0, 0, 30, 10, white)}
      {band(0, 10, 30, 10, red)}
      {band(0, 0, 10, 10, blue)}
      <circle cx="5" cy="5" r="2" className={white} />
    </>
  ),
  UY: (
    <>
      {across([4, white], [4, blue], [4, white], [4, blue], [4, white])}
      {band(0, 0, 11, 10, white)}
      <circle cx="5.5" cy="5" r="3" className={yellow} />
    </>
  ),
  PY: (
    <>
      {across([6.7, red], [6.6, white], [6.7, blue])}
      <circle cx="15" cy="10" r="2" className={yellow} />
    </>
  ),
  IT: upright(green, white, red),
  FR: upright(blue, white, red),
  BE: upright(black, yellow, red),
  IE: upright(green, white, orange),
  NG: upright(green, white, green),
  PE: upright(red, white, red),
  DE: across([6.7, black], [6.6, red], [6.7, yellow]),
  NL: across([6.7, red], [6.6, white], [6.7, blue]),
  CO: across([10, yellow], [5, blue], [5, red]),
  BO: across([6.7, red], [6.6, yellow], [6.7, green]),
}

/** A country's flag where we have one. Decorative: the code or name is beside it. */
export function Flag({ code, className }: { code: CountryCode; className?: string }) {
  const art = flags[code]
  if (art === undefined) return null
  return (
    <svg
      viewBox="0 0 30 20"
      aria-hidden="true"
      className={cn('h-3 w-4.5 shrink-0 overflow-hidden rounded-xs', className)}
    >
      {art}
    </svg>
  )
}

/** Every country by its name in the reader's language, Brazil first. */
export function useCountryOptions(): readonly { code: CountryCode; name: string }[] {
  const intl = useIntl()
  return useMemo(
    () =>
      countryCodes
        .map((value) => {
          const code = CountryCode.parse(value)
          return { code, name: intl.formatDisplayName(code, { type: 'region' }) ?? code }
        })
        .sort(
          (a, b) =>
            Number(b.code === 'BR') - Number(a.code === 'BR') ||
            a.name.localeCompare(b.name, intl.locale),
        ),
    [intl],
  )
}
