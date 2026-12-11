import { createContext, use } from 'react'

/**
 * Where a side panel that fills the window docks: an element beside the
 * shell's scrolling column, so the panel reaches the window's edge instead of
 * stopping at the page's padding and the room kept for its scrollbar. Its own
 * small module, so the shell provides it without loading the panel's code.
 */
export const SideDock = createContext<HTMLElement | null>(null)

/** For a screen that measures its room with the docked panel counted in. */
export function useSideDock(): HTMLElement | null {
  return use(SideDock)
}
