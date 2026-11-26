import { readableOn } from '@repo/design-tokens'
import { type CSSProperties, type ReactNode } from 'react'

/** The custom properties a picked colour arrives as. */
function paintOf(colour: string): CSSProperties {
  return Object.fromEntries([
    ['--team-colour', colour],
    ['--on-team-colour', readableOn(colour)],
  ])
}

/**
 * Paints what is inside with a colour someone picked for a team. Kit classes
 * carry `painted:` alternatives, so without a picked colour nothing changes.
 * It renders no box of its own.
 */
export function TeamPaint({
  colour,
  children,
}: {
  colour: string | undefined
  children: ReactNode
}) {
  if (colour === undefined) return children
  return (
    <span
      data-painted=""
      className="contents"
      /* The one inline style: a picked colour is data, not a token, and arrives as custom properties. */
      // eslint-disable-next-line no-restricted-syntax
      style={paintOf(colour)}
    >
      {children}
    </span>
  )
}
