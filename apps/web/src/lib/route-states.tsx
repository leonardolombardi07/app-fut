import { Link, useRouter } from '@tanstack/react-router'
import { FormattedMessage } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'

/*
 * What every route falls back to: a crash inside a screen, or an address that
 * matches nothing. Plain, calm, with one way forward.
 */

export function RouteError() {
  const router = useRouter()
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-3 px-6">
      <h1 className="font-display text-4xl leading-none uppercase">
        <FormattedMessage id="route.error.title" />
      </h1>
      <p className="text-text-muted">
        <FormattedMessage id="route.error.description" />
      </p>
      <Button
        data-testid="route-retry"
        onClick={() => {
          void router.invalidate()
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
