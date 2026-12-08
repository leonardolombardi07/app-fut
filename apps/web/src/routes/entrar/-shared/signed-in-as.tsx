import { FormattedMessage } from 'react-intl'

/**
 * Which account this browser is signed in to, and the way to another one:
 * a link someone else planted must not quietly become your profile. Leaving
 * comes back to `/entrar`; `beforeLeave` keeps what should wait for the next
 * account.
 */
export function SignedInAs({ email, beforeLeave }: { email: string; beforeLeave?: () => void }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-text-muted" data-testid="sign-in-as">
      <span>
        <FormattedMessage
          id="signIn.as"
          values={{ email: <strong className="text-text">{email}</strong> }}
        />
      </span>
      <a
        href="/sair?para=entrar"
        className="inline-flex min-h-11 items-center font-medium text-text underline underline-offset-4"
        data-testid="sign-in-switch"
        onClick={beforeLeave}
      >
        <FormattedMessage id="signIn.switch" />
      </a>
    </p>
  )
}
