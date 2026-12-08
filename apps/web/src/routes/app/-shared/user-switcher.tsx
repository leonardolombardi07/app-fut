import { useNavigate } from '@tanstack/react-router'
import { LogOut, UserRoundCog } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { prototypeEnabled } from '@/lib/data'
import { MacacosLogin, PersonaPicker } from '@/lib/mock-login'

const headingClass = 'text-sm font-semibold tracking-wide text-text-muted uppercase'

/** Mock-phase stand-in for signing out and in as someone else. */
function UserSwitcherSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const navigate = useNavigate()
  const personasId = useId()
  /* Off the current screen first, to one that does not depend on any group. */
  async function switching(apply: () => void) {
    onOpenChange(false)
    await navigate({ to: '/app/voce' })
    apply()
    await navigate({ to: '/app' })
  }
  function change(apply: () => void) {
    void switching(apply)
  }
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'nav.switchUser' })}
    >
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-2">
          <h3 id={personasId} className={headingClass}>
            <FormattedMessage id="dev.persona" />
          </h3>
          <PersonaPicker labelledBy={personasId} switching={change} />
        </section>
        <section className="flex flex-col gap-2">
          <h3 className={headingClass}>
            <FormattedMessage id="dev.macacos.title" />
          </h3>
          <MacacosLogin switching={change} />
        </section>
      </div>
    </Sheet>
  )
}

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
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  if (!prototypeEnabled) return <SignOut look={look} {...(className === undefined ? {} : { className })} />
  const label = intl.formatMessage({ id: 'nav.switchUser' })
  function show() {
    setOpen(true)
  }
  return (
    <>
      {look === 'icon' ? (
        <Tooltip label={label} side="right">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={label}
            data-testid="nav-switch-user"
            onClick={show}
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-xl text-text-muted hover:bg-surface-muted hover:text-text',
              className,
            )}
          >
            <UserRoundCog aria-hidden="true" className="size-5" />
          </button>
        </Tooltip>
      ) : (
        <button
          type="button"
          aria-haspopup="dialog"
          data-testid="you-switch-user"
          onClick={show}
          className={cn(buttonClass({ variant: 'secondary' }), 'gap-2', className)}
        >
          <UserRoundCog aria-hidden="true" className="size-4" />
          {label}
        </button>
      )}
      <UserSwitcherSheet open={open} onOpenChange={setOpen} />
    </>
  )
}
