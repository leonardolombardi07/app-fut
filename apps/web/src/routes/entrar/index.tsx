import { Link, createFileRoute } from '@tanstack/react-router'
import { useSyncExternalStore } from 'react'
import { FormattedMessage } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { cookieValue, viewerCookie } from '@/lib/data/wire'
import { pageHead } from '@/lib/head'

/*
 * How to get in, for someone without a session: the app is opened through the
 * access link an organizer sent (`/entrar/{token}`). Interim, like the links
 * themselves (docs/backend.md): real sign-in replaces both.
 */
export const Route = createFileRoute('/entrar/')({
  head: () => pageHead({ title: 'meta.signIn.title', hidden: true }),
  component: SignIn,
})

/* A cookie changes only by loading a page, so there is nothing to listen to. */
function never(): () => void {
  return function unsubscribe() {
    /* Nothing was subscribed to. */
  }
}

function hasSession(): boolean {
  return cookieValue(document.cookie, viewerCookie) !== undefined
}

function SignIn() {
  /* Read in the browser only: the server renders the page for someone signed out. */
  const signedIn = useSyncExternalStore(never, hasSession, () => false)
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6 py-10 md:max-w-2xl">
      <h1 className="font-display text-5xl leading-none uppercase">
        <FormattedMessage id="signIn.title" />
      </h1>
      <p className="text-lg text-text-muted">
        <FormattedMessage id="signIn.description" />
      </p>
      {signedIn ? (
        <div className="flex flex-col gap-3">
          <p className="text-text-muted" data-testid="sign-in-session">
            <FormattedMessage id="signIn.signedIn" />
          </p>
          <Link to="/app" data-testid="sign-in-open" className={buttonClass({ size: 'court' })}>
            <FormattedMessage id="signIn.open" />
          </Link>
          {/* A server route, so a plain link: the router has no page for it. */}
          <a
            href="/sair"
            data-testid="sign-in-leave"
            className={buttonClass({ variant: 'ghost', size: 'sm' })}
          >
            <FormattedMessage id="signIn.leave" />
          </a>
        </div>
      ) : null}
    </main>
  )
}
