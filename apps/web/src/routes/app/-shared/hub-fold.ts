/*
 * A hub header folds its tools into "..." by the width its title block gets
 * (CSS, on the `title` container). The menu is portalled out of that
 * container, where its width cannot reach, so as it opens it reads which tools
 * the header hides now and lists exactly those.
 */

/** Marks a header tool that may fold: `data-fold` names it for `foldedTools`. */
export function foldAttribute<Tool extends string>(tool: Tool): { 'data-fold': Tool } {
  return { 'data-fold': tool }
}

/** The tools whose place in the header has no box now (folded, or not this person's). */
export function foldedTools<Tool extends string>(
  root: HTMLElement | null,
  tools: readonly Tool[],
): ReadonlySet<Tool> {
  return new Set(
    tools.filter((tool) => {
      const element = root?.querySelector(`[data-fold="${tool}"]`)
      return element === null || element === undefined || element.getClientRects().length === 0
    }),
  )
}

/** A header's icons: a finger's 44px on a phone, one smaller size from there up. */
export const hubTool = 'sm:size-9 [&>svg]:size-4.5'

/*
 * The same fold in a pelada and a championship. The title keeps about 12rem;
 * the rest goes to the tools, which fold into "..." in the reverse of what
 * matters most (who comes, sharing, settings, then the level, the review and
 * the places, which the facts line names). "..." is as wide as an icon, so
 * the first step folds two. A phone keeps sharing and "..." only: its icons
 * are a finger's 44px, and the title needs the room more. Literal classes,
 * for Tailwind.
 */
export const hubShownFrom = {
  /* A pelada's alone: where the day is kept. The first to fold: it reports, the others act. */
  kept: 'hidden sm:@lg/title:flex',
  places: 'hidden sm:@md/title:flex',
  review: 'hidden sm:@md/title:flex',
  level: 'hidden sm:@sm/title:flex',
  settings: 'hidden sm:@xs/title:flex',
  participants: 'hidden sm:@2xs/title:flex',
} as const

/** "..." shows while anything this person has is folded (a championship's keeps deleting, so it stays). */
export function hubMoreUntil(organizer: boolean, level: boolean, kept = false): string {
  if (kept) return `${hubTool} sm:@lg/title:hidden`
  if (organizer) return `${hubTool} sm:@md/title:hidden`
  return `${hubTool} ${level ? 'sm:@sm/title:hidden' : 'sm:@2xs/title:hidden'}`
}
