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
