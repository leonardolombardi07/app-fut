import { Check, CircleAlert } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { chipClass } from '@/components/ui/chip'
import { cn } from '@/lib/cn'
import { type Step, type StepState } from './step'

const stateLabel = {
  ready: 'steps.state.ready',
  required: 'steps.state.required',
  set: 'steps.state.set',
  default: 'steps.state.default',
} as const

/**
 * Every step, each one a way to it: the flow is a guide, not a corridor. A
 * column beside the form where there is room; a row of chips that scrolls
 * sideways on a phone, bleeding into the padding of what holds it (`bleed`).
 */
export function StepsNav<Id extends string>({
  steps,
  current,
  showError,
  onGo,
  layout,
  bleed,
  testId,
}: {
  steps: readonly Step<Id>[]
  current: Id
  showError: boolean
  onGo: (step: Id) => void
  layout: 'column' | 'row'
  /** The row's classes that cancel and restore its holder's side padding. */
  bleed: string
  testId: string
}) {
  const intl = useIntl()

  return (
    <nav aria-label={intl.formatMessage({ id: 'steps.nav' })}>
      <ol
        className={cn(
          layout === 'column' ? 'flex flex-col gap-1' : 'flex snap-x gap-2 overflow-x-auto pb-1',
          layout === 'row' && bleed,
        )}
      >
        {steps.map(({ id, label, icon: Icon, state, stateText }, index) => {
          const here = id === current
          const alert = alerting(state, showError)
          return (
            <li key={id} className={layout === 'row' ? 'shrink-0 snap-start' : undefined}>
              <button
                type="button"
                aria-current={here ? 'step' : undefined}
                data-testid={`${testId}-step-${id}`}
                onClick={() => {
                  onGo(id)
                }}
                className={
                  layout === 'column'
                    ? cn(
                        'flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors',
                        here ? 'bg-surface-muted' : 'hover:bg-surface-muted',
                      )
                    : cn(chipClass(here), alert && !here && 'border-danger text-danger')
                }
              >
                {layout === 'column' ? (
                  <span
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-full border',
                      here ? 'border-text' : 'border-border',
                      alert && 'border-danger text-danger',
                    )}
                  >
                    {state === 'set' || state === 'ready' ? (
                      <Check aria-hidden="true" className="size-4" />
                    ) : alert ? (
                      <CircleAlert aria-hidden="true" className="size-4" />
                    ) : (
                      <Icon aria-hidden="true" className="size-4" />
                    )}
                  </span>
                ) : (
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                )}
                <span className={layout === 'column' ? 'min-w-0 flex-1' : undefined}>
                  <span className={layout === 'column' ? 'block font-semibold' : undefined}>
                    <span className="sr-only">
                      <FormattedMessage
                        id="steps.of"
                        values={{ step: index + 1, count: steps.length }}
                      />
                    </span>
                    {label}
                  </span>
                  {/* The state reads in the column; in a chip only a screen reader needs it. */}
                  <span
                    className={cn(
                      layout === 'column' ? 'block text-xs' : 'sr-only',
                      alert ? 'text-danger' : 'text-text-muted',
                    )}
                  >
                    {stateText ?? <FormattedMessage id={stateLabel[state]} />}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** A required step still empty turns red once the person has tried to finish. */
function alerting(state: StepState, showError: boolean): boolean {
  return state === 'required' && showError
}
