import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { firstField } from '@/lib/first-field'
import { type Step } from './step'
import { StepsNav } from './steps-nav'

export type { Step, StepState } from './step'

/** Where the person is in a stepped form, and the way to any other step. */
export type SteppedFormState<Id extends string> = {
  current: Id
  /**
   * To a step, from anywhere: the list, the footer, a summary's link, a
   * failed final action. Closes the summary and starts the step at its top.
   */
  go: (step: Id) => void
  summaryOpen: boolean
  setSummaryOpen: (open: boolean) => void
  /** The frame's top, which `go` scrolls back to. Only `SteppedForm` sets it. */
  top: RefObject<HTMLDivElement | null>
}

export function useSteppedForm<Id extends string>(first: Id): SteppedFormState<Id> {
  const top = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState<Id>(first)
  const [summaryOpen, setSummaryOpen] = useState(false)

  function go(step: Id): void {
    setCurrent(step)
    setSummaryOpen(false)
    /* A new step starts at its top, not where the last one was scrolled to. */
    const frame = top.current
    if (frame !== null && frame.getBoundingClientRect().top < scrollerTop(frame)) {
      frame.scrollIntoView({ block: 'start' })
    }
  }

  return { current, go, summaryOpen, setSummaryOpen, top }
}

/**
 * Where what scrolls the form begins on screen: the nearest ancestor that
 * scrolls (the shell's column, a full-screen surface's body), else the
 * window. Not the page helpers: the form may sit over another screen.
 */
function scrollerTop(element: HTMLElement): number {
  for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
    if (parent === document.body) break
    const { overflowY } = getComputedStyle(parent)
    if (overflowY === 'auto' || overflowY === 'scroll') return parent.getBoundingClientRect().top
  }
  return 0
}

/** What depends on what holds the form: the padding the phone's chips bleed into, where the footer sits. */
const hosts = {
  /* A route's Screen: its padding. The phone's bar is gone while a form is on screen (`data-no-bar`), so `--nav-bar` is the safe area alone. */
  screen: {
    bleed: '-mx-4 px-4 @2xl/screen:-mx-8 @2xl/screen:px-8',
    footer: 'bottom-over-nav',
  },
  /* A surface over the whole window, padded 1rem a side, with nothing under it. */
  'full-screen': {
    bleed: '-mx-4 px-4',
    footer: 'bottom-3',
  },
} as const

/**
 * A form in steps that can be finished from the first one: easy with very
 * little and with a lot. Every step stays mounted and only the current one
 * shows, so a step left keeps what was typed in it. Each step is a tap away
 * in its list (a column beside the form where there is room, a row of chips
 * on a phone, with where the person is and a progress bar), the footer stays
 * within reach with back, forward and the final action, and a summary of the
 * whole sits in a column of its own, beside the list, or in a sheet on a phone.
 *
 * It lays out by its own container (`@container/stepped`), so it works in a
 * route's `Screen` and in a full-screen surface opened over another screen
 * (`host`). It stays in `routes/app/-shared`, not `components/ui`, because it
 * is the app's frame, not a primitive: it knows the shell (the navigation
 * bar it hides on a phone, the Screen's padding its chips bleed into) and the
 * app's own words for steps.
 *
 * A phone shows no navigation bar while it is on screen, wherever it is
 * hosted (`data-no-bar`, styles.css): the flow's footer is the bar at the
 * thumb, and a second one under it would compete with it. From tablet width
 * up the rail stays.
 *
 * The form keeps its data; this keeps where the person is (`useSteppedForm`).
 */
export function SteppedForm<Id extends string>({
  form,
  steps,
  showError,
  disabled = false,
  submit,
  alert,
  summary,
  host = 'screen',
  testId,
}: {
  form: SteppedFormState<Id>
  /** In order. */
  steps: readonly Step<Id>[]
  /** Once the final action has failed: the required steps still empty turn red. */
  showError: boolean
  /** While the final action is sending: no moving between steps. */
  disabled?: boolean
  /** The final action, at the footer's end on every step. */
  submit: ReactNode
  /** Above the footer's buttons, such as what is still missing. */
  alert?: ReactNode
  summary?: {
    title: string
    content: ReactNode
    /** The phone sheet's footer: the final action again, full width. */
    footer: ReactNode
  }
  host?: keyof typeof hosts
  /** Prefix of every test id inside: `-step-<id>`, `-panel-<id>`, `-progress`, `-back`, `-next`, `-summary-open`, `-summary-sheet`. */
  testId: string
}) {
  const intl = useIntl()
  const { current, go } = form
  const index = steps.findIndex((step) => step.id === current)
  const step = steps[index]
  const previous = steps[index - 1]
  const next = steps[index + 1]
  /* Forward from a step left as it comes skips it; from one filled or changed it continues. */
  const asItComes = step?.state === 'default'

  /*
   * The form opens at its first field, and a step the person moves to starts
   * at its own. On opening, focus a surface already put inside the form (a
   * sheet's `initialFocus`) stays where it is.
   */
  const shown = useRef<Id | undefined>(undefined)
  useEffect(() => {
    if (shown.current === current) return
    const opening = shown.current === undefined
    shown.current = current
    const frame = form.top.current
    if (frame === null || (opening && frame.contains(document.activeElement))) return
    const panel = frame.querySelector(`[data-step-panel="${current}"]`)
    if (!(panel instanceof HTMLElement)) return
    firstField(panel, undefined)?.focus({ preventScroll: true })
  }, [current, form.top])

  return (
    <div ref={form.top} className="@container/stepped scroll-mt-4" data-no-bar="">
      <div className="grid grid-cols-1 gap-6 @steps-beside/stepped:grid-cols-4 @steps-beside/stepped:items-start @steps-beside/stepped:gap-8 @steps-wide/stepped:grid-cols-12">
        {/*
         * Beside the form where there is room: the steps, and the summary until it
         * has a column of its own. Kept in view only then: with the summary under
         * them it may be taller than the window.
         */}
        <div className="hidden @steps-beside/stepped:flex @steps-beside/stepped:flex-col @steps-beside/stepped:gap-6 @steps-wide/stepped:sticky @steps-wide/stepped:top-4 @steps-wide/stepped:col-span-3">
          <StepsNav
            layout="column"
            steps={steps}
            current={current}
            showError={showError}
            onGo={go}
            bleed={hosts[host].bleed}
            testId={testId}
          />
          {summary === undefined ? null : (
            <Card className="@steps-wide/stepped:hidden">{summary.content}</Card>
          )}
        </div>

        <div
          className={cn(
            'flex min-w-0 flex-col gap-4 @steps-beside/stepped:col-span-3',
            summary === undefined
              ? '@steps-wide/stepped:col-span-9'
              : '@steps-wide/stepped:col-span-6',
          )}
        >
          {/* On a phone: where the person is, every step a tap away, and the summary on demand. */}
          <div className="flex flex-col gap-3 @steps-beside/stepped:hidden">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <p
                className="text-sm font-semibold text-text-muted"
                data-testid={`${testId}-progress`}
              >
                <FormattedMessage id="steps.of" values={{ step: index + 1, count: steps.length }} />
              </p>
              {summary === undefined ? null : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="pointer-coarse:min-h-11"
                  data-testid={`${testId}-summary-open`}
                  onClick={() => {
                    form.setSummaryOpen(true)
                  }}
                >
                  <FormattedMessage id="steps.summary.open" />
                </Button>
              )}
            </div>
            <div className="flex gap-1" aria-hidden="true">
              {steps.map(({ id }, at) => (
                <span
                  key={id}
                  className={cn('h-1 flex-1 rounded-full', at <= index ? 'bg-action' : 'bg-border')}
                />
              ))}
            </div>
            <StepsNav
              layout="row"
              steps={steps}
              current={current}
              showError={showError}
              onGo={go}
              bleed={hosts[host].bleed}
              testId={testId}
            />
          </div>

          {/* All mounted, one shown: a step left keeps what was typed in it, a picture's preview too. */}
          {steps.map(({ id, content }) => (
            <div
              key={id}
              hidden={id !== current}
              data-step-panel={id}
              data-testid={`${testId}-panel-${id}`}
            >
              {content}
            </div>
          ))}

          {/* Always within reach: at the thumb above the safe area on a phone, at the foot of the window from there up. */}
          <div
            className={cn(
              'sticky z-10 flex flex-col gap-2 rounded-2xl border border-border bg-surface p-3',
              hosts[host].footer,
            )}
          >
            {alert}
            {/* Wraps where the final action is more than one button and the room is a phone's. */}
            <div className="flex flex-wrap items-center gap-2">
              {previous === undefined ? null : (
                <IconButton
                  label={intl.formatMessage({ id: 'steps.back' })}
                  disabled={disabled}
                  data-testid={`${testId}-back`}
                  onClick={() => {
                    go(previous.id)
                  }}
                >
                  <ArrowLeft aria-hidden="true" className="size-5" />
                </IconButton>
              )}
              {next === undefined ? null : (
                <Button
                  variant={asItComes ? 'ghost' : 'secondary'}
                  disabled={disabled}
                  data-testid={`${testId}-next`}
                  onClick={() => {
                    go(next.id)
                  }}
                >
                  {step?.forward ??
                    intl.formatMessage({ id: asItComes ? 'steps.skip' : 'steps.next' })}
                </Button>
              )}
              <div className="ml-auto">{submit}</div>
            </div>
          </div>
        </div>

        {summary === undefined ? null : (
          <aside className="hidden @steps-wide/stepped:sticky @steps-wide/stepped:top-4 @steps-wide/stepped:col-span-3 @steps-wide/stepped:block">
            <Card>{summary.content}</Card>
          </aside>
        )}
      </div>

      {summary === undefined ? null : (
        <Sheet
          labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
          open={form.summaryOpen}
          onOpenChange={form.setSummaryOpen}
          title={summary.title}
          testId={`${testId}-summary-sheet`}
          footer={summary.footer}
        >
          {summary.content}
        </Sheet>
      )}
    </div>
  )
}
