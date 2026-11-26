import { useLocation } from '@tanstack/react-router'

/**
 * Whether undo is offered on this screen. Not where money is: what was just
 * done there cannot be undone, so undo would take back something out of sight.
 */
export function useHistoryHere(): boolean {
  return !useLocation().pathname.endsWith('/caixa')
}
