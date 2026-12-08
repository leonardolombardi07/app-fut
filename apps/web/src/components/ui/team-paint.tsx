import { readableOn } from '@repo/design-tokens'
import { type CSSProperties, type ReactNode } from 'react'

function paintOf(worn: string): CSSProperties {
  return Object.fromEntries([
    ['--team-colour', worn],
    ['--on-team-colour', readableOn(worn)],
  ])
}

/**
 * The first colour is the shirt worn; the others are alternatives. Team
 * surfaces carry `painted:` alternatives, so without picked colours nothing
 * changes.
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
      /* Inline: a picked colour is data, not a token, and arrives as custom properties. */
      // eslint-disable-next-line no-restricted-syntax
      style={paintOf(worn)}
    >
      {children}
    </span>
  )
}
