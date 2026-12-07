import { currentPhase, phasesOf, type Phase } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { type Championship } from '@/lib/competition/use-championship'
import { cn } from '@/lib/cn'
import { teamNameById, useTeamName } from '@/lib/team-label'

/** The championship's stages as phases, computed once per screen and passed down. */
export function usePhases(championship: Championship): Phase[] {
  const { view, matches } = championship
  return useMemo(() => phasesOf(view, matches), [view, matches])
}

/**
 * The phase a table or bracket view shows: the one the address names when it
 * is of that shape, else the one being played, else the nearest of that shape.
 */
export function shownPhase(
  phases: readonly Phase[],
  shape: Phase['shape'],
  stageId: string | undefined,
): Phase | undefined {
  const own = phases.filter((phase) => phase.shape === shape)
  const named = own.find((phase) => phase.stage.id === stageId)
  if (named !== undefined) return named
  const current = currentPhase(phases)
  return current?.shape === shape ? current : (currentPhase(own) ?? own[0])
}

/** Where a phase stands, in a few words: to come, how far, or what it decided. */
export function PhaseStatusText({
  phase,
  championship,
}: {
  phase: Phase
  championship: Championship
}) {
  const teamName = useTeamName()
  if (phase.status === 'upcoming') return <FormattedMessage id="phase.status.upcoming" />
  if (phase.status === 'running') {
    return phase.total === 0 ? (
      <FormattedMessage id="phase.status.running" />
    ) : (
      <FormattedMessage
        id="phase.status.progress"
        values={{ played: phase.played, total: phase.total }}
      />
    )
  }
  const [first] = phase.through
  if (phase.last && first !== undefined) {
    return (
      <FormattedMessage
        id="competition.champion"
        values={{ team: teamNameById(teamName, championship.teams, first) }}
      />
    )
  }
  if (!phase.last && phase.through.length > 0) {
    return <FormattedMessage id="phase.status.through" values={{ count: phase.through.length }} />
  }
  return <FormattedMessage id="phase.status.done" />
}

/**
 * The way between a championship's phases (C16.21): every stage of its
 * format, in order and by name, with where it stands. A row of steps joined
 * by a line where the hub is wide; chips that scroll sideways where it is
 * narrow, the open one brought into view. A phase opens its own view: its
 * table, or its bracket. A one-phase championship shows its one phase.
 */
export function PhaseNav({
  championship,
  phases,
  shown,
}: {
  championship: Championship
  phases: readonly Phase[]
  /** The phase on screen. */
  shown: Phase | undefined
}) {
  const intl = useIntl()
  const params = { competitionId: championship.competition.id }
  return (
    <nav aria-label={intl.formatMessage({ id: 'phase.nav.label' })} data-testid="phase-nav">
      <ol className="scroll-strip -mx-4 flex gap-2 overflow-x-auto px-4 @2xl/hub:-mx-8 @2xl/hub:px-8 @3xl/hub:mx-0 @3xl/hub:gap-0 @3xl/hub:px-0">
        {phases.map((phase, index) => {
          const active = phase.stage.id === shown?.stage.id
          const className = cn(
            'flex min-h-14 min-w-0 items-center gap-3 rounded-2xl border px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
            active
              ? 'border-action bg-surface-muted'
              : 'border-border bg-surface hover:bg-surface-muted',
          )
          const content = (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold tabular-nums',
                  phase.status === 'done'
                    ? 'border-positive text-positive'
                    : active || phase.status === 'running'
                      ? 'border-action bg-action text-on-action'
                      : 'border-border text-text-muted',
                )}
              >
                {phase.status === 'done' ? <Check className="size-4" /> : index + 1}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="sr-only">
                  <FormattedMessage
                    id="phase.step"
                    values={{ number: index + 1, total: phases.length }}
                  />
                </span>
                <span className="truncate text-sm font-semibold">{phase.stage.name}</span>
                <span className="truncate text-xs text-text-muted">
                  <PhaseStatusText phase={phase} championship={championship} />
                </span>
              </span>
            </>
          )
          const link = {
            params,
            search: { fase: phase.stage.id },
            /* A move between phases is not a step back, as between the hub's areas. */
            replace: true,
            'aria-current': active ? ('page' as const) : undefined,
            'data-testid': `phase-${phase.stage.id}`,
            className,
            ref: active ? reveal : undefined,
          }
          return (
            <li
              key={phase.stage.id}
              className="flex max-w-64 shrink-0 items-center @3xl/hub:max-w-none @3xl/hub:min-w-0 @3xl/hub:shrink @3xl/hub:last:flex-none @3xl/hub:flex-1"
            >
              {phase.shape === 'table' ? (
                <Link to="/app/campeonatos/$competitionId/tabela" {...link}>
                  {content}
                </Link>
              ) : (
                <Link to="/app/campeonatos/$competitionId/chave" {...link}>
                  {content}
                </Link>
              )}
              {index === phases.length - 1 ? null : (
                <span
                  aria-hidden="true"
                  className="mx-2 hidden h-px min-w-4 flex-1 bg-border @3xl/hub:block"
                />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** The open phase is brought into view on a narrow strip, never cut off. */
function reveal(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
