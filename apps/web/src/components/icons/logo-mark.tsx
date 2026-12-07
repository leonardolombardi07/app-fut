import { logoBall, logoLines, logoPanel, logoSize, logoTile } from './logo-geometry'

/*
 * One path filled even-odd: the ball and its lines cut out of the tile, the
 * panel filled back in. The volt version is only in the favicons and the
 * share image.
 */
const knockout = `${logoTile}${logoLines}${logoBall}${logoPanel}`

/** Decorative: the name beside it (or a hidden one) does the naming. */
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
