import { useEffect, useSyncExternalStore } from 'react'

/** The two everyday themes. The court themes belong to the session-day board. */
export type AppTheme = 'light' | 'dark'

const storageKey = 'ui:theme'
const changeEvent = 'ui:theme-change'

function read(): AppTheme {
  return window.localStorage.getItem(storageKey) === 'dark' ? 'dark' : 'light'
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(changeEvent, onChange)
  window.addEventListener('storage', onChange)
  return function unsubscribe() {
    window.removeEventListener(changeEvent, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function setAppTheme(theme: AppTheme): void {
  window.localStorage.setItem(storageKey, theme)
  window.dispatchEvent(new Event(changeEvent))
}

/** The stored theme, applied to the document while the caller is mounted. */
export function useAppTheme(): AppTheme {
  const theme = useSyncExternalStore(subscribe, read, () => 'light' as const)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  return theme
}
