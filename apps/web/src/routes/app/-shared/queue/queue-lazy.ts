import { lazySheet } from '@/components/ui/sheet'

/**
 * The sheet of what waits to be sent and what this device keeps, on demand:
 * one for every place that opens it (the shell's line, a day's header, the
 * person's own screen).
 */
export const Queue = lazySheet(() => import('./queue-sheet').then((module) => module.QueueSheet))
