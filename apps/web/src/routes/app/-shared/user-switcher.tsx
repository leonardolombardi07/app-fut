import { useNavigate } from '@tanstack/react-router'
import { UserRoundCog } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { prototypeEnabled } from '@/lib/data'
import { MacacosLogin, PersonaPicker } from '@/lib/mock-login'

const headingClass = 'text-sm font-semibold tracking-wide text-text-muted uppercase'

/**
 * Mock-phase stand-in for signing out and in as someone else: the seed's
 * personas, then anyone of the real group. Switching goes home, to the new
 * person's own group.
 */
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
  /*
   * Off the current screen first, to the person's own, which does not depend
   * on any group; then become the new person and go to their home.
   */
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
 * The way into the switcher. `icon` for the rail, beside Você; `button` for
 * the person's own screen, which is where phones reach it. Absent when the
 * prototype is off: there is a real sign-in then.
 */
export function UserSwitcher({
  look,
  className,
}: {
  look: 'icon' | 'button'
  className?: string
}) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  if (!prototypeEnabled) return null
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
