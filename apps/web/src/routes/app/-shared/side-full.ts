import { createContext, useContext } from 'react'

/* Apart from the shell's host, so a view's frame (`side-view.tsx`) and the host it draws in need not import each other. */

export const SideFullContext = createContext(false)

/** The screen owns the whole window (the board, the scoreboard): a view opens over it. */
export function useSideFull(): boolean {
  return useContext(SideFullContext)
}
