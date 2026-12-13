import { Link, useCanGoBack, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { useEffect, type MouseEvent } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { isCodeLoadFailure } from '@/lib/code-load-failure'
import { isLoadFailure } from '@/lib/load-failure'
import { reportCaught } from '@/lib/telemetry'

export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter()
  /* With no connection, code that did not arrive is nobody's bug; with one it is (a file a deploy lost). */
  const codeOffline =
    isCodeLoadFailure(error) && typeof navigator !== 'undefined' && !navigator.onLine
  useEffect(() => {
    if (!codeOffline) reportCaught(error)
  }, [error, codeOffline])
  /* A screen's data or code that could not be loaded is not a crash: say so. */
  const unloaded = isLoadFailure(error) || isCodeLoadFailure(error)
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
      <NotFoundActions home="/" />
    </main>
  )
}

/**
 * The two ways out of anything that is not there or not yours to see: the
 * start, and back where the person came from. Back falls to the start when
 * this was the first page opened.
 */
export function NotFoundActions({ home }: { home: '/' | '/app' }) {
  const router = useRouter()
  const canGoBack = useCanGoBack()

  function onBack(event: MouseEvent<HTMLAnchorElement>) {
    /* A modified click means a new tab or window: let the link do that. */
    const plain =
      event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
    if (!plain || !canGoBack) return
    event.preventDefault()
    router.history.back()
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Link to={home} className={buttonClass()} data-testid="not-found-home">
        <FormattedMessage id="common.notFound.action" />
      </Link>
      <Link
        to={home}
        onClick={onBack}
        className={buttonClass({ variant: 'secondary' })}
        data-testid="not-found-back"
      >
        <FormattedMessage id="common.back" />
      </Link>
    </div>
  )
}
