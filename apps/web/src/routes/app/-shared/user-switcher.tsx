import { LogOut } from 'lucide-react'
import { Suspense } from 'react'
import { useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { prototypeEnabled } from '@/lib/data'
import { onDemand } from '@/lib/on-demand'

/* Its own chunk, which a build for the real API never fetches. */
const { Component: PersonaSwitcher } = onDemand(() =>
  import('./persona-switcher').then((module) => module.PersonaSwitcher),
)

/**
 * On the real API, the same two places hold the way out: `/sair` ends the
 * session on the server and comes back to the sign-in page. A plain link,
 * since that address is answered by the server, not by a screen. No question
 * first: signing in again is the way back.
 */
function SignOut({ look, className }: { look: 'icon' | 'button'; className?: string }) {
  const intl = useIntl()
  const label = intl.formatMessage({ id: 'nav.signOut' })
  if (look === 'icon') {
    return (
      <Tooltip label={label} side="right">
        <a
          href="/sair"
          aria-label={label}
          data-testid="nav-sign-out"
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-xl text-text-muted hover:bg-surface-muted hover:text-text',
            className,
          )}
        >
          <LogOut aria-hidden="true" className="size-5" />
        </a>
      </Tooltip>
    )
  }
  return (
    <a
      href="/sair"
      data-testid="you-sign-out"
      className={cn(buttonClass({ variant: 'secondary' }), 'gap-2', className)}
    >
      <LogOut aria-hidden="true" className="size-4" />
      {label}
    </a>
  )
}

/**
 * `icon` for the rail; `button` for the person's own screen, where phones
 * reach it. The prototype switches persona here; the real API signs out.
 */
export function UserSwitcher({ look, className }: { look: 'icon' | 'button'; className?: string }) {
  if (!prototypeEnabled)
    return <SignOut look={look} {...(className === undefined ? {} : { className })} />
  return (
    <Suspense fallback={null}>
      <PersonaSwitcher look={look} {...(className === undefined ? {} : { className })} />
    </Suspense>
  )
}
