import { Link, type LinkProps } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'

type ScreenProps = {
  title: string
  /** Shown above the title in small caps, e.g. the group name. */
  kicker?: string
  /** Where the back arrow goes. Top-level screens have none. */
  back?: Pick<LinkProps, 'to' | 'params' | 'search'>
  /** Controls at the right edge of the header. */
  actions?: ReactNode
  children: ReactNode
  className?: string
}

/** The frame every signed-in screen shares: a header and a scrolling column. */
export function Screen({ title, kicker, back, actions, children, className }: ScreenProps) {
  const intl = useIntl()
  return (
    <>
      <header className="sticky top-0 z-10 flex min-h-16 items-center gap-2 border-b border-border bg-surface px-4">
        {back === undefined ? null : (
          <Tooltip label={intl.formatMessage({ id: 'common.back' })}>
            <Link
              {...back}
              aria-label={intl.formatMessage({ id: 'common.back' })}
              data-testid="screen-back"
              className="-ml-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-surface-muted"
            >
              <ArrowLeft aria-hidden="true" />
            </Link>
          </Tooltip>
        )}
        <div className="min-w-0 flex-1">
          {kicker === undefined ? null : (
            <p className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
              {kicker}
            </p>
          )}
          <h1 className="truncate font-display text-2xl leading-tight uppercase">{title}</h1>
        </div>
        {actions}
      </header>
      <main className={cn('pb-nav flex flex-col gap-4 px-4 pt-4 md:px-8 md:pb-10', className)}>
        {children}
      </main>
    </>
  )
}

/** A titled group of content inside a screen. */
export function Section({
  title,
  action,
  children,
}: {
  title: string
  /** A link or button aligned with the title, e.g. "Ver tudo". */
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
