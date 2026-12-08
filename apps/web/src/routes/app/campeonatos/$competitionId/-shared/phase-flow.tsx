import { stageDestinations, type Phase, type Stage } from '@repo/domain'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { useIntl } from 'react-intl'
import { useEntryText } from '@/lib/competition/bracket-flow'

/** Between two boxes: down where they stack, right where they sit side by side. */
function Arrow() {
  return (
    <span aria-hidden="true" className="flex shrink-0 justify-center text-text-muted">
      <ArrowDown className="size-4 @2xl/hub:hidden" />
      <ArrowRight className="hidden size-4 @2xl/hub:block" />
    </span>
  )
}

function Box({ title, lines }: { title: string; lines: readonly string[] }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col rounded-xl border border-border px-3 py-2">
      <span className="text-xs font-semibold text-text-muted">{title}</span>
      <ul className="flex flex-col text-sm">
        {lines.map((line) => (
          <li key={line} className="min-w-0 break-words">
            {line}
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Where the shown phase's teams come from and where it sends them: the
 * arrows between phases, in words. Stacked on a narrow hub, in a row on a
 * wide one; left out for a championship of one phase.
 */
export function PhaseFlow({ phase, stages }: { phase: Phase; stages: readonly Stage[] }) {
  const intl = useIntl()
  const entryText = useEntryText(stages)
  if (stages.length < 2) return null
  const { stage } = phase
  const from = stage.entries.map(entryText)
  const to = phase.last
    ? [intl.formatMessage({ id: 'phase.flow.champion' })]
    : stageDestinations(stages, stage.id).map((row) =>
        intl.formatMessage(
          { id: 'phase.flow.sends' },
          {
            who: intl.formatList(row.entries.map(entryText), { type: 'conjunction' }),
            stage: row.stage.name,
          },
        ),
      )
  return (
    <section
      aria-label={intl.formatMessage({ id: 'phase.flow.label' })}
      className="flex flex-col gap-1.5 @2xl/hub:flex-row @2xl/hub:items-center @2xl/hub:gap-3"
      data-testid="phase-flow"
    >
      <Box title={intl.formatMessage({ id: 'phase.flow.from' })} lines={from} />
      <Arrow />
      <div className="flex min-w-0 flex-1 items-center justify-center rounded-xl border border-action px-3 py-2 text-sm font-semibold">
        {stage.name}
      </div>
      {to.length === 0 ? null : (
        <>
          <Arrow />
          <Box title={intl.formatMessage({ id: 'phase.flow.to' })} lines={to} />
        </>
      )}
    </section>
  )
}
