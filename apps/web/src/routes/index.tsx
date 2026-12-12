import { InviteId } from '@repo/domain'
import { seedIds } from '@repo/mocks/ids'
import { Link, createFileRoute } from '@tanstack/react-router'
import { FormattedMessage } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { prototypeEnabled } from '@/lib/data/prototype'
import { pageHead, siteData } from '@/lib/head'

/* Public entry. Server-rendered: it needs no data. */
export const Route = createFileRoute('/')({
  head: () => pageHead({ description: 'meta.description', path: '/', data: [siteData()] }),
  component: Landing,
})

function Landing() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6 py-10 md:max-w-2xl">
      <p className="text-sm font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="landing.kicker" />
      </p>
      <h1 className="font-display text-7xl leading-none uppercase">
        <FormattedMessage id="landing.title" />
      </h1>
      <p className="text-lg text-text-muted">
        <FormattedMessage id="landing.subtitle" />
      </p>
      <div className="flex flex-col gap-3">
        {/* The release and preview workflows look for this test id after a deploy: keep it. */}
        <Link to="/app" data-testid="landing-open" className={buttonClass({ size: 'court' })}>
          <FormattedMessage id="landing.open" />
        </Link>
        {/* Seeded data and the screen index exist only in the prototype. */}
        {prototypeEnabled ? <PrototypeLinks /> : null}
      </div>
      {/* The home page names the policy and the terms: Google's review of the sign-in client asks for them. */}
      <div className="flex flex-wrap gap-x-4">
        <Link
          to="/privacidade"
          data-testid="landing-privacy"
          className="flex min-h-11 items-center text-sm text-text-muted underline underline-offset-4 hover:text-text"
        >
          <FormattedMessage id="nav.privacy" />
        </Link>
        <Link
          to="/termos"
          data-testid="landing-terms"
          className="flex min-h-11 items-center text-sm text-text-muted underline underline-offset-4 hover:text-text"
        >
          <FormattedMessage id="nav.terms" />
        </Link>
      </div>
    </main>
  )
}

function PrototypeLinks() {
  return (
    <>
      <Link
        to="/i/$inviteId"
        params={{ inviteId: InviteId.parse(seedIds.invite) }}
        data-testid="landing-invite"
        className={buttonClass({ variant: 'secondary' })}
      >
        <FormattedMessage id="landing.invite" />
      </Link>
      <Link to="/dev" className={buttonClass({ variant: 'ghost', size: 'sm' })}>
        <FormattedMessage id="landing.dev" />
      </Link>
    </>
  )
}
