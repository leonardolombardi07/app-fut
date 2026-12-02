import { logoBall, logoLines, logoPanel, logoSize, logoTile } from './logo-geometry'

/*
 * The four shapes as one path filled even-odd: the tile, with the ball and its
 * speed lines cut out of it and the ball's centre panel filled back in. One
 * colour, `currentColor`, so the mark takes the text colour of the base
 * register; the volt version is only in the favicons and the share image.
 */
const knockout = `${logoTile}${logoLines}${logoBall}${logoPanel}`

/** The brand mark: decorative, so the name beside it (or a hidden one) does the naming. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${logoSize} ${logoSize}`}
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path fill="currentColor" fillRule="evenodd" d={knockout} />
    </svg>
  )
}
