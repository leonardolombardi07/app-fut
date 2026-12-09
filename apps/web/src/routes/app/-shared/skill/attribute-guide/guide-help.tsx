import { BookOpen, CircleHelp } from 'lucide-react'
import { createContext, use, useState, useSyncExternalStore, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { lazySheet } from '@/components/ui/sheet'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { type GuideTarget } from './sections'

/* Long and read once in a while: its code and its text load as it is about to open. */
const guideSheet = lazySheet(() => import('./guide-sheet').then((module) => module.GuideSheet))

/* Kept on this device: once someone has opened the guide or said no, the offer stays away. */
const offerKey = 'guide:attributes'
const listeners = new Set<() => void>()

function seen(): boolean {
  return window.localStorage.getItem(offerKey) !== null
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

function markSeen(): void {
  if (seen()) return
  window.localStorage.setItem(offerKey, 'seen')
  for (const listener of listeners) listener()
}

const FullContext = createContext(false)

/**
 * Inside a surface that already fills the window (the add-player flow), the
 * guide fills it too: a narrower layer over it would read as a step back.
 */
export function GuideFullScreen({ children }: { children: ReactNode }) {
  return <FullContext value>{children}</FullContext>
}

/** The host renders `sheet` where it stays mounted while the guide is open. */
function useGuide(): {
  open: (target: GuideTarget | undefined) => void
  intent: typeof guideSheet.intent
  sheet: ReactNode
} {
  const full = use(FullContext)
  const [state, setState] = useState<{ open: boolean; target: GuideTarget | undefined }>({
    open: false,
    target: undefined,
  })
  return {
    open(target) {
      markSeen()
      setState({ open: true, target })
    },
    intent: guideSheet.intent,
    sheet: (
      <guideSheet.Sheet
        open={state.open}
        onOpenChange={(open) => {
          setState((current) => ({ ...current, open }))
        }}
        target={state.target}
        full={full}
      />
    ),
  }
}

/**
 * The way into the guide from wherever attributes are rated or shown.
 * `icon`: a "?" in a line of text; `button`: an icon button in a toolbar or a
 * sheet's header; `link`: the words, where there is room to say it.
 */
export function GuideHelp({
  target,
  look = 'icon',
  className,
}: {
  /** Where it opens; left out, at the top. */
  target?: GuideTarget
  look?: 'icon' | 'button' | 'link'
  className?: string
}) {
  const intl = useIntl()
  const guide = useGuide()
  const label = intl.formatMessage({ id: 'attribute.guide.help' })
  function open() {
    guide.open(target)
  }
  return (
    <>
      {look === 'button' ? (
        <IconButton
          label={label}
          className={cn('size-11 md:size-9', className)}
          data-testid="attribute-guide-open"
          onClick={open}
          {...guide.intent}
        >
          <CircleHelp aria-hidden="true" className="size-4" />
        </IconButton>
      ) : look === 'link' ? (
        <Button
          variant="ghost"
          size="sm"
          className={cn('max-md:min-h-11', className)}
          data-testid="attribute-guide-open"
          onClick={open}
          {...guide.intent}
        >
          <BookOpen aria-hidden="true" className="size-4" />
          <FormattedMessage id="attribute.guide.open" />
        </Button>
      ) : (
        <Tooltip label={label}>
          <button
            type="button"
            aria-label={label}
            data-testid="attribute-guide-open"
            className={cn(
              'relative inline-flex size-5 shrink-0 items-center justify-center rounded-full text-text-muted hover:text-text focus-visible:text-text',
              /* A finger needs 44px; the icon stays small in the line of text. */
              'after:absolute after:-inset-3',
              className,
            )}
            onClick={(event) => {
              /* Inside a <summary> a click would also fold the details. */
              event.preventDefault()
              open()
            }}
            {...guide.intent}
          >
            <CircleHelp aria-hidden="true" className="size-4" />
          </button>
        </Tooltip>
      )}
      {guide.sheet}
    </>
  )
}

/**
 * Offered, never forced, to someone about to rate their first player: one
 * line they can follow or dismiss, gone for good on this device either way.
 */
export function GuideOffer() {
  const intl = useIntl()
  /* On the server nobody knows: nothing shows until the device says it has not been seen. */
  const shown = !useSyncExternalStore(subscribe, seen, () => true)
  const guide = useGuide()
  return (
    <>
      {shown ? (
        <div
          role="note"
          aria-label={intl.formatMessage({ id: 'attribute.guide.offer.title' })}
          className="flex flex-col gap-2 rounded-xl bg-surface-muted p-3 text-sm"
          data-testid="attribute-guide-offer"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="font-semibold">
              <FormattedMessage id="attribute.guide.offer.title" />
            </p>
            <p className="text-text-muted">
              <FormattedMessage id="attribute.guide.offer.body" />
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="max-md:min-h-11"
              data-testid="attribute-guide-offer-open"
              onClick={() => {
                guide.open('purpose')
              }}
              {...guide.intent}
            >
              <BookOpen aria-hidden="true" className="size-4" />
              <FormattedMessage id="attribute.guide.offer.open" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="max-md:min-h-11"
              data-testid="attribute-guide-offer-dismiss"
              onClick={markSeen}
            >
              <FormattedMessage id="attribute.guide.offer.dismiss" />
            </Button>
          </div>
        </div>
      ) : null}
      {guide.sheet}
    </>
  )
}
