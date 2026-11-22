import { useEffect, useState } from 'react'
import { preloadAll } from './collections'

export type DataState = 'loading' | 'ready' | 'failed'

/**
 * Whether the app's data has arrived. Screens render only when it is `ready`,
 * so "still loading" is never mistaken for "does not exist".
 */
export function useDataState(): DataState {
  const [state, setState] = useState<DataState>('loading')
  useEffect(() => {
    let cancelled = false
    preloadAll().then(
      () => {
        if (!cancelled) setState('ready')
      },
      () => {
        if (!cancelled) setState('failed')
      },
    )
    return function cancel() {
      cancelled = true
    }
  }, [])
  return state
}
