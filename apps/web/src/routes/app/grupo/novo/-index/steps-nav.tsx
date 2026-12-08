import { Check, CircleAlert } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { chipClass } from '@/components/ui/chip'
import { cn } from '@/lib/cn'
import { partSet, type GroupDraft } from './draft'
import { stepById, stepIds, type StepId } from './steps'

/** Where a step stands: the first is ready or missing something, the others set or left as they come. */
function stateOf(
  draft: GroupDraft,
  step: StepId,
  ready: boolean,
): 'ready' | 'missing' | 'set' | 'default' {
  if (step === 'basico') return ready ? 'ready' : 'missing'
  return partSet(draft, step) ? 'set' : 'default'
}

const stateLabel = {
  ready: 'newGroup.step.ready',
  missing: 'newGroup.step.required',
  set: 'newGroup.step.set',
  default: 'newGroup.step.default',
} as const

/**
 * Every step, each one a way to it: the flow is a guide, not a corridor. A
 * column beside the form where there is room; a row of chips that scrolls
 * sideways on a phone.
 */
export function StepsNav({
  draft,
  current,
  ready,
  showError,
  onGo,
  layout,
}: {
  draft: GroupDraft
  current: StepId
  /** The first step has what a group needs. */
  ready: boolean
  showError: boolean
  onGo: (step: StepId) => void
  layout: 'column' | 'row'
}) {
  const intl = useIntl()

  return (
    <nav aria-label={intl.formatMessage({ id: 'newGroup.steps' })}>
      <ol
        className={cn(
          layout === 'column'
            ? 'flex flex-col gap-1'
            : '-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 @2xl/screen:-mx-8 @2xl/screen:px-8',
        )}
      >
        {stepIds.map((step, index) => {
          const { label, icon: Icon } = stepById[step]
          const state = stateOf(draft, step, ready)
          const here = step === current
          const alert = state === 'missing' && showError
          return (
            <li key={step} className={layout === 'row' ? 'shrink-0 snap-start' : undefined}>
              <button
                type="button"
                aria-current={here ? 'step' : undefined}
                data-testid={`new-group-step-${step}`}
                onClick={() => {
                  onGo(step)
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
                        id="newGroup.step.of"
                        values={{ step: index + 1, count: stepIds.length }}
                      />
                    </span>
                    <FormattedMessage id={label} />
                  </span>
                  {/* The state reads in the column; in a chip only a screen reader needs it. */}
                  <span
                    className={cn(
                      layout === 'column' ? 'block text-xs' : 'sr-only',
                      alert ? 'text-danger' : 'text-text-muted',
                    )}
                  >
                    <FormattedMessage id={stateLabel[state]} />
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
