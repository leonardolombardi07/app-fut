import { createLucideIcon } from 'lucide-react'

/*
 * A solid pictogram rather than Lucide's 2px outline: a kicker and a defender
 * sliding in for the ball read as a squad only as filled silhouettes. Drawn on
 * a sketch grid and fitted to Lucide's 24px box by one transform, so limb
 * widths scale with the figures. The scene is wide, so it spans the full width
 * to keep its height close to its neighbours'.
 */
const fit = 'matrix(0.196 0 0 0.196 -9.41 -1.72)'

/** The squad (elenco): a kick and a slide tackle for the same ball. */
export const SlideTackle = createLucideIcon('slide-tackle', [
  [
    'path',
    {
      d: 'M48 88.5 L68.5 47.8 L58.8 48 L52.8 47.8 L51.2 47 L50 45 L50.5 41.2 L51.8 40 L54 39.2 L72 38.8 L79.5 36.8 L84.5 37.2 L84.5 36.5 L82 34.5 L80.8 31.5 L80.8 27.5 L81.8 25 L84.5 22 L86.5 21 L91.8 21 L94 22 L97 25.2 L98 28.2 L98 30.5 L97 33.8 L94 37 L92 38 L88 38 L87.2 38.8 L92.5 41 L98 44.8 L101 48 L103 51.8 L104 55 L104.2 61 L103 68 L101.2 72.2 L99.8 74 L97.8 74.8 L95.2 74 L94 72.2 L94 69 L95.8 63.8 L95.8 60.2 L94.8 56.5 L92.2 53.8 L66 104.8 L64 108 L62 109.2 L58.2 108.8 L57 107.5 L56.2 104.2 L58 99 L59 97.8 L69 74.2 L68.2 73.8 L67.2 74.5 L56.2 92 L54.8 93.5 L53.2 94.2 L51 94.2 L49.2 93.5 L48 92 Z',
      fill: 'currentColor',
      stroke: 'none',
      transform: fit,
      key: 'kicker',
    },
  ],
  [
    'circle',
    {
      cx: '101',
      cy: '102',
      r: '9',
      fill: 'currentColor',
      stroke: 'none',
      transform: fit,
      key: 'ball',
    },
  ],
  [
    'circle',
    {
      cx: '158',
      cy: '68',
      r: '9',
      fill: 'currentColor',
      stroke: 'none',
      transform: fit,
      key: 'defender-head',
    },
  ],
  [
    'path',
    {
      d: 'M145.5 76.3 L158.5 83.8 L143.6 107.2 L132.4 100.8 Z',
      fill: 'currentColor',
      strokeWidth: 3,
      transform: fit,
      key: 'defender-body',
    },
  ],
  ['path', { d: 'M155 84 L166 104', strokeWidth: 8.5, transform: fit, key: 'defender-arm-back' }],
  ['path', { d: 'M150 80 L140 66', strokeWidth: 8.5, transform: fit, key: 'defender-arm-up' }],
  ['path', { d: 'M138 104 L114 92', strokeWidth: 10.5, transform: fit, key: 'defender-leg-up' }],
  [
    'path',
    { d: 'M138 106 L128 114 L116 114', strokeWidth: 10, transform: fit, key: 'defender-leg-bent' },
  ],
])
