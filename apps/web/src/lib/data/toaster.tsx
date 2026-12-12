import { Suspense, useEffect } from 'react'
import { onDemand } from '@/lib/on-demand'
import { ToastRegion } from '@/lib/toast-region'
import { useToast } from './toast-store'

/*
 * The toast's own code (its close button, that button's tooltip) stays out
 * of the first script, which every page pays for. It is fetched once the page
 * is idle, so a failure that comes with the connection gone still shows.
 */
const { Component: ToastCard, preload } = onDemand(() =>
  import('./toast-card').then((module) => module.ToastCard),
)

export function Toaster() {
  const toast = useToast()
  useEffect(() => {
    if (typeof requestIdleCallback !== 'function') {
      const timer = setTimeout(preload, 1500)
      return function unmount() {
        clearTimeout(timer)
      }
    }
    const handle = requestIdleCallback(preload, { timeout: 5000 })
    return function unmount() {
      cancelIdleCallback(handle)
    }
  }, [])
  return (
    <ToastRegion>
      {toast === undefined ? null : (
        <Suspense fallback={null}>
          <ToastCard toast={toast} />
        </Suspense>
      )}
    </ToastRegion>
  )
}
