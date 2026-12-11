import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'

/** The calm frame of every sign-in page: one column, centred, room to breathe. */
export function Frame({
  title,
  children,
  testId,
}: {
  title: ReactNode
  children: ReactNode
  testId: string
}) {
  return (
    <main
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-5 py-10 md:max-w-lg md:px-6"
      data-testid={testId}
    >
      <h1 className="font-display text-4xl leading-none uppercase md:text-5xl">{title}</h1>
      {children}
      {/* Read before an account is made, and asked for by the sign-in providers. */}
      <div className="flex flex-wrap gap-x-4">
        <a
          href="/privacidade"
          data-testid="sign-in-privacy"
          className="flex min-h-11 items-center text-sm text-text-muted underline underline-offset-4 hover:text-text"
        >
          <FormattedMessage id="nav.privacy" />
        </a>
        <a
          href="/termos"
          data-testid="sign-in-terms"
          className="flex min-h-11 items-center text-sm text-text-muted underline underline-offset-4 hover:text-text"
        >
          <FormattedMessage id="nav.terms" />
        </a>
      </div>
    </main>
  )
}

/** A note that must be read: what went wrong, or what to do next. */
export function Notice({
  tone = 'muted',
  children,
  testId,
}: {
  tone?: 'muted' | 'danger'
  children: ReactNode
  testId?: string
}) {
  return (
    <p
      role={tone === 'danger' ? 'alert' : undefined}
      data-testid={testId}
      className={
        tone === 'danger'
          ? 'rounded-xl border border-danger px-4 py-3 text-danger'
          : 'text-text-muted'
      }
    >
      {children}
    </p>
  )
}
