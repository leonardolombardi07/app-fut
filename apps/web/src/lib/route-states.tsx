import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { useEffect } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { reportCaught } from '@/lib/telemetry'

/*
 * What every route falls back to: a crash inside a screen, or an address that
 * matches nothing. Plain, calm, with one way forward.
 */

export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter()
  useEffect(() => {
    reportCaught(error)
  }, [error])
  /*
   * A screen's data that could not be loaded is not a crash: say so. Told by
   * name, so this file, on every page, does not import the data layer.
   */
  const unloaded = error instanceof Error && error.name === 'DataLoadFailed'
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-3 px-6">
      <h1 className="font-display text-4xl leading-none uppercase">
        <FormattedMessage id={unloaded ? 'data.failed.title' : 'route.error.title'} />
      </h1>
      <p className="text-text-muted">
        <FormattedMessage id={unloaded ? 'data.failed.description' : 'route.error.description'} />
      </p>
      <Button
        data-testid="route-retry"
        onClick={() => {
          /* What failed to load is read again from scratch, as after the shell's own failure. */
          if (unloaded) window.location.reload()
          else void router.invalidate()
        }}
      >
        <FormattedMessage id="data.failed.retry" />
      </Button>
      <Link to="/" className={buttonClass({ variant: 'ghost' })}>
        <FormattedMessage id="common.notFound.action" />
      </Link>
    </main>
  )
}

export function RouteNotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-3 px-6">
      <h1 className="font-display text-4xl leading-none uppercase">
        <FormattedMessage id="common.notFound.title" />
      </h1>
      <p className="text-text-muted">
        <FormattedMessage id="common.notFound.description" />
      </p>
      <Link to="/" className={buttonClass()}>
        <FormattedMessage id="common.notFound.action" />
      </Link>
    </main>
  )
}
