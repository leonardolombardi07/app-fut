import { lazy, useState, type ComponentType } from 'react'
import { reloadForNewBuild } from './stale-build'

/**
 * A component whose code loads on demand, with a way to fetch it ahead.
 *
 * `React.lazy` alone suspends on its first render even when the code is
 * already here (it only asks once rendered), and React then holds the
 * fallback for about 300 ms before showing what arrived. Here, once the code
 * has loaded, a new mount renders it straight away; only a mount before that
 * suspends, so wrap it in `Suspense`. Declare it once, at module scope.
 */
export function onDemand<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  let loaded: ComponentType<Props> | undefined
  let loading: Promise<{ default: ComponentType<Props> }> | undefined
  function start() {
    loading ??= load().then(
      (component) => {
        loaded = component
        return { default: component }
      },
      (error: unknown) => {
        /*
         * Not kept: a fetch ahead that failed (no signal for a moment) must not
         * leave the piece broken for good. Code missing after a deploy loads
         * the page again instead.
         */
        loading = undefined
        reloadForNewBuild()
        throw error
      },
    )
    return loading
  }
  const Lazy = lazy(start)
  function OnDemand(props: Props) {
    /* Chosen once per mount: switching from the lazy one to the loaded one would remount it. */
    const [Shown] = useState<ComponentType<Props>>(() => loaded ?? Lazy)
    return <Shown {...props} />
  }
  /** Fetches the code now. Safe to call often. */
  function preload(): void {
    start().catch(() => undefined)
  }
  return { Component: OnDemand, preload }
}
