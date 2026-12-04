import { lazySheet } from '@/components/ui/sheet'

/** The review sheet loads with the first intent to open it, never with the screen. */
export const reviewSheet = lazySheet(() =>
  import('./review-sheet').then((module) => module.ReviewSheet),
)
