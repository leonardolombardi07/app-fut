import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'

/* A finger gets the 44px it needs without the title's row growing. */
const coarse =
  'relative pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:inset-x-0'

/**
 * A hub's name, cut to fit its row. Cut short, it is a button that opens it
 * to its full text and closes it again (tap, click or keyboard); whole, it is
 * plain text. An open name stays a control while it needs more room than the
 * cut gives, so it can close; once it would fit cut (the row widened), it is
 * plain text again.
 */
export function HubTitle({
  text,
  cut,
  className,
  testId,
}: {
  text: string
  /** One line (`truncate`) or two (`line-clamp-2`). */
  cut: 'line' | 'lines'
  /** The heading's own: its place in the title grid and its type. */
  className: string
  testId: string
}) {
  const intl = useIntl()
  const hint = useId()
  const ref = useRef<HTMLSpanElement>(null)
  const [overflows, setOverflows] = useState(false)
  const [open, setOpen] = useState(false)
  const control = open || overflows
  const clamp = cut === 'line' ? 'truncate' : 'line-clamp-2 break-words'

  useLayoutEffect(() => {
    const element = ref.current
    if (element === null) return
    const lines = cut === 'line' ? 1 : 2
    function check(): void {
      if (element === null) return
      if (open) {
        /* Open, and as short as the cut allows (a side panel closed): it fits, so it is text again. */
        const lineHeight = Number.parseFloat(getComputedStyle(element).lineHeight)
        if (Math.round(element.scrollHeight / lineHeight) <= lines) setOpen(false)
        return
      }
      setOverflows(
        element.scrollWidth > element.clientWidth + 1 ||
          element.scrollHeight > element.clientHeight + 1,
      )
    }
    check()
    const observer = new ResizeObserver(check)
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
    /* `control` moves the text into or out of the button: a new element to watch. */
  }, [text, open, control, cut])

  return (
    <>
      <h1 className={cn('min-w-0', className)} data-testid={testId}>
        {control ? (
          <button
            type="button"
            aria-expanded={open}
            aria-describedby={hint}
            data-testid={`${testId}-toggle`}
            className={cn(
              'block w-full min-w-0 cursor-pointer rounded-sm text-left uppercase focus-visible:outline-2 focus-visible:outline-action',
              coarse,
            )}
            onClick={() => {
              setOpen(!open)
            }}
          >
            <span ref={ref} className={cn('block', open ? 'break-words' : clamp)}>
              {text}
            </span>
          </button>
        ) : (
          <span ref={ref} className={cn('block', clamp)}>
            {text}
          </span>
        )}
      </h1>
      {/* Apart from the heading, so the name it announces is the name alone. */}
      {control ? (
        <span id={hint} className="sr-only">
          {intl.formatMessage({ id: open ? 'hub.title.close' : 'hub.title.open' })}
        </span>
      ) : null}
    </>
  )
}
