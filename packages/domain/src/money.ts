import { z } from 'zod'

/** Money is always an integer number of centavos. Never floating-point reais. */
export const Centavos = z.number().int().brand<'Centavos'>()
export type Centavos = z.infer<typeof Centavos>

export function centavos(value: number): Centavos {
  return Centavos.parse(value)
}

/**
 * The most one caixa entry, fee, court cost or hiring price may be: R$ 100.000,00.
 * Far above anything an amateur group moves, and low enough that sums and splits
 * stay exact. A cap on what is sent, never on what is stored: a row written
 * before it existed still reads.
 */
export const maxEntryCentavos = 10_000_000

/** An amount a command may send: whole centavos, at most `maxEntryCentavos`. */
export const EntryCentavos = Centavos.refine(
  (value) => value <= maxEntryCentavos,
  'At most R$ 100.000,00 in one entry',
)

/**
 * Split a total into `parts` shares that differ by at most one centavo and
 * always sum back to the total. The larger shares come first.
 */
export function splitEvenly(total: Centavos, parts: number): Centavos[] {
  if (!Number.isInteger(parts) || parts <= 0) {
    throw new RangeError('parts must be a positive integer')
  }
  if (total < 0) {
    throw new RangeError('total must not be negative')
  }
  const base = Math.floor(total / parts)
  const remainder = total - base * parts
  return Array.from({ length: parts }, (_, i) => centavos(i < remainder ? base + 1 : base))
}

/**
 * Typed reais to integer centavos, without floating point: "1.234,56",
 * "1234.5", "R$ 30" all work. `undefined` for anything else, and for more than
 * `maxEntryCentavos`, so a form never sends what the API refuses.
 */
export function parseCentavos(text: string): Centavos | undefined {
  const cleaned = text.replace(/R\$|\s/g, '')
  if (cleaned === '') return undefined
  let whole: string
  let fraction = ''
  const comma = cleaned.lastIndexOf(',')
  if (comma >= 0) {
    whole = cleaned.slice(0, comma).replace(/\./g, '')
    fraction = cleaned.slice(comma + 1)
  } else {
    const dot = cleaned.lastIndexOf('.')
    /* "12.5" and "12.50" are decimals; "1.200" is a thousand. */
    if (dot >= 0 && cleaned.length - dot - 1 <= 2) {
      whole = cleaned.slice(0, dot).replace(/\./g, '')
      fraction = cleaned.slice(dot + 1)
    } else {
      whole = cleaned.replace(/\./g, '')
    }
  }
  if (!/^\d+$/.test(whole || '0') || !/^\d{0,2}$/.test(fraction)) return undefined
  const value = Number(whole || '0') * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(value) && value <= maxEntryCentavos ? centavos(value) : undefined
}
