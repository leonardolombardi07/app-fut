import { Link, useCanGoBack, useRouter, type LinkProps } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { type MouseEvent } from 'react'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { stepsOut } from './history-trail'

/**
 * Returns as the browser's back does; `to` is only where it goes when there is
 * no earlier screen in the app. It stays a real link to `to`, so opening it in
 * a new tab still lands somewhere sane. With `leave`, it returns to the last
 * page outside the area in one step.
 */
export function BackLink({
  className,
  leave,
  ...to
}: Pick<LinkProps, 'to' | 'params' | 'search'> & {
  className?: string | undefined
  /** Such as `/app/pelada/<id>`; ending in `/`, only the pages under it. */
  leave?: string
}) {
  const intl = useIntl()
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const label = intl.formatMessage({ id: 'common.back' })

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    /* A modified click means a new tab or window: let the link do that. */
    const plain =
      event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
    if (!plain) return
    if (leave !== undefined) {
      const steps = stepsOut(leave, router.history.location.state.__TSR_index)
      if (steps === undefined) return
      event.preventDefault()
      router.history.go(steps)
      return
    }
    if (!canGoBack) return
    event.preventDefault()
    router.history.back()
  }

  return (
    <Tooltip label={label}>
      <Link
        {...to}
        aria-label={label}
        data-testid="screen-back"
        onClick={onClick}
        className={cn(
          '-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-muted',
          className,
        )}
      >
        <ArrowLeft aria-hidden="true" />
      </Link>
    </Tooltip>
  )
}
