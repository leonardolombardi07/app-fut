import { type Position } from './player'

/*
 * Turns a pasted WhatsApp-style list into roster rows. This deterministic
 * parser is the stand-in behind the AI `interpret` port during the mock phase:
 * the real model will return the same shape.
 */

export type ImportedRow = {
  name: string
  position: Position | undefined
  /** Text found in parentheses that was not a position, e.g. "(convidado do Leo)". */
  note: string | undefined
}

const goalkeeperWords = /\b(goleiros?|gol|gk)\b/i
const headerWords =
  /\b(lista|pelada|futebol|fut|confirmados?|presen[cç]a|hor[aá]rio|local|quadra|pix|valor)\b/i
const sectionOutfield = /^\s*(linha|jogadores?|atletas?)\s*:?\s*$/i
const sectionKeepers = /^\s*goleiros?\s*:?\s*$/i
const sectionEnd = /^\s*(espera|suplentes?|reservas?|ausentes?|fora|n[aã]o vai|n[aã]o v[aã]o)\b/i
const leadingMarker = /^\s*(?:\d{1,2}\s*[.)\-:]?|[-*•>]+)\s*/

/** Strip emoji and other pictographs without touching accented letters. */
function stripSymbols(text: string): string {
  return text.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
}

function titleCase(name: string): string {
  return name
    .toLowerCase()
    .split(/\s+/)
    .map((word) =>
      word.length > 2 || word === name.toLowerCase()
        ? word.charAt(0).toUpperCase() + word.slice(1)
        : word,
    )
    .join(' ')
}

export function parseRosterText(text: string): ImportedRow[] {
  const rows: ImportedRow[] = []
  const seen = new Set<string>()
  let section: 'outfield' | 'goalkeepers' = 'outfield'

  for (const rawLine of text.split(/\r?\n/)) {
    const line = stripSymbols(rawLine).trim()
    if (line === '') continue
    if (sectionKeepers.test(line)) {
      section = 'goalkeepers'
      continue
    }
    if (sectionOutfield.test(line)) {
      section = 'outfield'
      continue
    }
    if (sectionEnd.test(line)) break

    const numbered = /^\s*\d{1,2}\s*[.)\-:]/.test(line)
    let rest = line.replace(leadingMarker, '').trim()
    if (rest === '') continue
    /* Unnumbered lines that look like a title, a date or a price are not players. */
    if (!numbered && (headerWords.test(rest) || /\d/.test(rest))) continue

    const parenthesised = /\(([^)]*)\)/.exec(rest)?.[1]?.trim()
    rest = rest.replace(/\([^)]*\)/g, '').trim()
    const trailing = /\s[-–]\s*(.+)$/.exec(rest)?.[1]?.trim()
    if (trailing !== undefined) rest = rest.replace(/\s[-–]\s*.+$/, '').trim()

    const hints = [parenthesised, trailing].filter((hint): hint is string => Boolean(hint))
    const isGoalkeeper =
      section === 'goalkeepers' || hints.some((hint) => goalkeeperWords.test(hint))
    const note = hints.find((hint) => !goalkeeperWords.test(hint))

    const name = titleCase(rest.replace(/\s+/g, ' '))
    if (name.length < 2) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    rows.push({ name, position: isGoalkeeper ? 'goalkeeper' : undefined, note })
  }
  return rows
}
