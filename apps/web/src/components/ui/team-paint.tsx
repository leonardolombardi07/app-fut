import { readableOn } from '@repo/design-tokens'
import { type CSSProperties, type ReactNode } from 'react'

/** The custom properties picked colours arrive as: the primary, its text, then the rest. */
function paintOf([primary, ...rest]: readonly [string, ...string[]]): CSSProperties {
  const properties: [string, string][] = [
    ['--team-colour', primary],
    ['--on-team-colour', readableOn(primary)],
    ...rest.map((colour, index): [string, string] => [`--team-colour-${index + 2}`, colour]),
  ]
  return Object.fromEntries(properties)
}

/**
 * Paints what is inside with the colours someone picked for a team, primary
 * first. Team surfaces carry `painted:` alternatives, so without picked colours
 * nothing changes. It renders no box of its own.
 */
export function TeamPaint({
  colours,
  children,
}: {
  colours: readonly string[] | undefined
  children: ReactNode
}) {
  const [primary, ...rest] = colours ?? []
  if (primary === undefined) return children
  return (
    <span
      data-painted=""
      className="contents"
      /* The one inline style: a picked colour is data, not a token, and arrives as custom properties. */
      // eslint-disable-next-line no-restricted-syntax
      style={paintOf([primary, ...rest])}
    >
      {children}
    </span>
  )
}
