/*
 * Punctuation that sits between translated pieces. It is not translatable text,
 * so it lives here as named values instead of as literals in JSX (which the
 * i18n lint rule rejects on purpose).
 */

/** Separator between two facts on one line: "Meia (dot) Mensalista". */
export const dot = ' · '

/** Stands between two teams before a match has a score. */
export const versus = 'x'

/** "2-1" */
export function scoreText(score: { home: number; away: number }): string {
  return `${score.home}-${score.away}`
}

/** A value nobody knows yet. */
export const unknownValue = '-'

/** "34'": the minute of a match. */
export function minuteText(minute: number): string {
  return `${minute}'`
}

/** Between visible text and the hidden or styled text that completes it. */
export const space = ' '

/** Keeps a mark (the required asterisk) on the line of the word before it. */
export const wordJoiner = '\u2060'

/** Between a hidden label and the value shown after it: "Ver como: Quadro". */
export const colon = ': '

/** Beside a place that is shared with another team: "3=". */
export const sharedPlace = '='

/** Between parts of a list that is not a sentence: "pror., 4-3 pen.". */
export const comma = ', '

/** "(pror., 4-3 pen.)": what follows a score, in parentheses. */
export function parens(text: string): string {
  return `(${text})`
}

/** "2 (4)": a side's goals, then its shoot-out kicks in parentheses. */
export function withKicks(goals: number | string, kicks: number): string {
  return `${goals} (${kicks})`
}
