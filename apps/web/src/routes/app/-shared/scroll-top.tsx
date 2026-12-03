import { ArrowUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'

/** Shown once the page has been scrolled this many window heights. */
const after = 1.5

/**
 * Back to the top of a long page whose header scrolled away. Desktop and
 * tablet only: on a phone the bottom bar's corner is the thumb's, and the
 * system already scrolls up from the status bar.
 */
export function ScrollTop() {
  const intl = useIntl()
  const [shown, setShown] = useState(false)
  useEffect(() => {
    function onScroll() {
      setShown(window.scrollY > window.innerHeight * after)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return function stop() {
      window.removeEventListener('scroll', onScroll)
    }
  }, [])
  const label = intl.formatMessage({ id: 'common.scrollTop' })
  return (
    <Tooltip label={label} side="left">
      <button
        type="button"
        aria-label={label}
        data-testid="scroll-top"
        tabIndex={shown ? 0 : -1}
        aria-hidden={!shown}
        onClick={() => {
          window.scrollTo({
            top: 0,
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
              ? 'auto'
              : 'smooth',
          })
        }}
        className={cn(
          'fixed right-6 bottom-6 z-20 hidden size-11 items-center justify-center rounded-full border border-border bg-surface text-text shadow-lg transition-opacity hover:bg-surface-muted md:flex',
          shown ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      >
        <ArrowUp aria-hidden="true" className="size-5" />
      </button>
    </Tooltip>
  )
}
