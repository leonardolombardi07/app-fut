import { z } from 'zod'

/** Money is always an integer number of centavos. Never floating-point reais. */
export const Centavos = z.number().int().brand<'Centavos'>()
export type Centavos = z.infer<typeof Centavos>

export function centavos(value: number): Centavos {
  return Centavos.parse(value)
}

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
