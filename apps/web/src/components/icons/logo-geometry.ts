/*
 * The brand mark, drawn once on a 32-unit grid: a ball on the move, three
 * speed lines trailing it, inside a rounded tile. Plain data with no imports,
 * so the in-app mark and the script that renders the favicons and the share
 * image (`apps/web/scripts/brand-assets.ts`) draw exactly the same shape.
 */

/** Side of the grid the mark is drawn on. */
export const logoSize = 32

/** The rounded tile behind everything. */
export const logoTile =
  'M8 0H24A8 8 0 0 1 32 8V24A8 8 0 0 1 24 32H8A8 8 0 0 1 0 24V8A8 8 0 0 1 8 0Z'

/** The ball, with the motion lines trailing to its left. */
export const logoBall = 'M27.5 16A7.5 7.5 0 1 0 12.5 16A7.5 7.5 0 1 0 27.5 16Z'

/** The centre panel that makes the disc read as a football. */
export const logoPanel = 'M20 13.1L22.76 15.1L21.7 18.35H18.3L17.24 15.1Z'

/** Speed lines, longest in the middle: stadium shapes 3 units tall. */
export const logoLines =
  'M8 9.5H11.4A1.5 1.5 0 0 1 11.4 12.5H8A1.5 1.5 0 0 1 8 9.5Z' +
  'M4.5 14.5H9.5A1.5 1.5 0 0 1 9.5 17.5H4.5A1.5 1.5 0 0 1 4.5 14.5Z' +
  'M7 19.5H11.4A1.5 1.5 0 0 1 11.4 22.5H7A1.5 1.5 0 0 1 7 19.5Z'
