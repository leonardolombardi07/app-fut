import { useEffect } from 'react'
import { redo, undo } from '@/lib/data'
import { useHistoryHere } from '../-shared/use-history-here'

/* Inputs where Ctrl+Z is the browser's own undo of what is being typed. */
const typed = new Set([
  'text',
  'search',
  'email',
  'tel',
  'url',
  'number',
  'password',
  'date',
  'time',
])

function isTyping(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true
  if (target instanceof HTMLInputElement) return typed.has(target.type)
  return target instanceof HTMLElement && target.isContentEditable
}

/** Ctrl or Cmd+Z undoes; with Shift, or Ctrl+Y, redoes. */
export function useHistoryKeys(): void {
  const here = useHistoryHere()
  useEffect(() => {
    if (!here) return
    function press(event: KeyboardEvent): void {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || isTyping(event.target)) return
      const key = event.key.toLowerCase()
      if (key === 'z') {
        if (event.shiftKey) redo()
        else undo()
      } else if (key === 'y' && event.ctrlKey) {
        redo()
      } else {
        return
      }
      event.preventDefault()
    }
    window.addEventListener('keydown', press)
    return function unmount() {
      window.removeEventListener('keydown', press)
    }
  }, [here])
}
