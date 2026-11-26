import { createLucideIcon } from 'lucide-react'

/*
 * Lucide has no football. Drawn on its 24px grid and 2px stroke so it sits
 * among its icons: the ball, the centre pentagon, and a seam from each of the
 * pentagon's corners out to the edge.
 */

/** A session (pelada): the app's mark for a day of football. */
export const SoccerBall = createLucideIcon('soccer-ball', [
  ['circle', { cx: '12', cy: '12', r: '10', key: 'ball' }],
  ['path', { d: 'M12 8 L15.8 10.76 L14.35 15.24 L9.65 15.24 L8.2 10.76 Z', key: 'pentagon' }],
  ['path', { d: 'M12 8 V2', key: 'seam-top' }],
  ['path', { d: 'M15.8 10.76 L21.51 8.91', key: 'seam-right' }],
  ['path', { d: 'M14.35 15.24 L17.88 20.09', key: 'seam-bottom-right' }],
  ['path', { d: 'M9.65 15.24 L6.12 20.09', key: 'seam-bottom-left' }],
  ['path', { d: 'M8.2 10.76 L2.49 8.91', key: 'seam-left' }],
])
