import { createContext, use } from 'react'

/** Moves the story to a chapter, by its place in it. */
export const GoTo = createContext<(index: number) => void>(() => undefined)

export function useGoTo(): (index: number) => void {
  return use(GoTo)
}
