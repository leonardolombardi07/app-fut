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
