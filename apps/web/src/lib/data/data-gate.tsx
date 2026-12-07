import { CatchBoundary, type ErrorComponentProps } from '@tanstack/react-router'
import { Suspense, useEffect, type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { reportCaught } from '@/lib/telemetry'
import { DataLoadFailed, useDataState } from './ready'
import { startRealtime } from './signals'

function Skeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 pt-6 md:max-w-5xl md:px-8"
      data-testid="data-loading"
    >
      <span className="sr-only">
        <FormattedMessage id="data.loading" />
      </span>
      <div className="h-8 w-2/3 animate-pulse rounded-lg bg-surface-muted" />
      <div className="h-40 animate-pulse rounded-2xl bg-surface-muted" />
      <div className="h-20 animate-pulse rounded-2xl bg-surface-muted" />
      <div className="h-20 animate-pulse rounded-2xl bg-surface-muted" />
    </div>
  )
}

/** The data could not be loaded: say so, and offer to try again. */
function Failed() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-3 px-6">
      <h1 className="font-display text-4xl leading-none uppercase">
        <FormattedMessage id="data.failed.title" />
      </h1>
      <p className="text-text-muted">
        <FormattedMessage id="data.failed.description" />
      </p>
      <Button
        onClick={() => {
          window.location.reload()
        }}
      >
        <FormattedMessage id="data.failed.retry" />
      </Button>
    </main>
  )
}

/**
 * Renders its children only once all of the app's data has arrived, so a
 * screen never mistakes "still loading" for "does not exist". Shows a skeleton
 * meanwhile and a way out if the data cannot be loaded. For the pages outside
 * the signed-in area; that area loads progressively (`DataBoundary`).
 */
export function DataGate({ children }: { children: ReactNode }) {
  /*
   * Before the first read: what changes while it loads must not be missed.
   * During render on purpose, since the read starts in an effect below; it
   * only adds a listener once, so rendering twice changes nothing.
   */
  startRealtime()
  const state = useDataState()
  if (state === 'ready') return children
  if (state === 'loading') return <Skeleton />
  return <Failed />
}

/**
 * Progressive loading: each read waits for its own resource (`useReady`), so
 * whatever is inside renders as soon as what it reads has arrived. Suspense
 * boundaries further in show skeletons shaped like their screens; this one
 * shows `fallback` until the outermost reads are in, and a way out when a
 * resource cannot be loaded. Any other error goes on to the router's handling.
 */
export function DataBoundary({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  /* Before the first read, as in `DataGate`. */
  startRealtime()
  return (
    <CatchBoundary getResetKey={() => 'data'} errorComponent={DataError}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </CatchBoundary>
  )
}

function DataError({ error }: ErrorComponentProps) {
  if (error instanceof DataLoadFailed) return <ReportedFailure error={error} />
  /* Not ours: on to the next boundary, as if this one were not here. */
  throw error
}

/** The data could not be loaded, and the boundary caught it: say so, and report it. */
function ReportedFailure({ error }: { error: DataLoadFailed }) {
  useEffect(() => {
    reportCaught(error)
  }, [error])
  return <Failed />
}
