import { readableOn } from '@repo/design-tokens'
import { type CSSProperties, type ReactNode } from 'react'

/** The custom properties a worn colour arrives as: the colour and the text on it. */
function paintOf(worn: string): CSSProperties {
  return Object.fromEntries([
    ['--team-colour', worn],
    ['--on-team-colour', readableOn(worn)],
  ])
}

/**
 * Paints what is inside with the shirt a team wears: the first of its colours,
 * the others being alternatives it is not wearing. Team surfaces carry `painted:` alternatives, so without picked colours
 * nothing changes. It renders no box of its own.
 */
export function TeamPaint({
  colours,
  children,
}: {
  colours: readonly string[] | undefined
  children: ReactNode
}) {
  const worn = colours?.[0]
  if (worn === undefined) return children
  return (
    <span
      data-painted=""
      className="contents"
      /* The one inline style: a picked colour is data, not a token, and arrives as custom properties. */
      // eslint-disable-next-line no-restricted-syntax
      style={paintOf(worn)}
    >
      {children}
    </span>
  )
}
