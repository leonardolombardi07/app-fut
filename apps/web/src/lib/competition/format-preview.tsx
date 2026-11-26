import { type Stage } from '@repo/domain'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/cn'

/* Drawn with boxes and borders only: decorative, so the text next to it carries the meaning. */

function LeagueShape({ rows }: { rows: number }) {
  return (
    <span className="flex w-10 flex-col gap-0.5">
      {Array.from({ length: rows }, (_, index) => (
        <span
          key={index}
          className={cn('h-1 rounded-full', index < 2 ? 'bg-action' : 'bg-border')}
        />
      ))}
    </span>
  )
}

function GroupsShape({ groups }: { groups: number }) {
  return (
    <span className="grid grid-cols-2 gap-1">
      {Array.from({ length: Math.min(groups, 8) }, (_, index) => (
        <span
          key={index}
          className="flex size-4 flex-col justify-center gap-px rounded-sm border border-border p-px"
        >
          <span className="h-px bg-action" />
          <span className="h-px bg-border" />
          <span className="h-px bg-border" />
        </span>
      ))}
    </span>
  )
}

function BracketShape({ rounds }: { rounds: number }) {
  return (
    <span className="flex items-center gap-0.5">
      {Array.from({ length: rounds }, (_, round) => (
        <span key={round} className="flex flex-col justify-around gap-0.5">
          {Array.from({ length: 2 ** (rounds - round - 1) }, (_, tie) => (
            <span
              key={tie}
              className="h-2 w-2.5 rounded-r-sm border border-l-0 border-text-muted"
            />
          ))}
        </span>
      ))}
    </span>
  )
}

/** Swiss rounds: short rows, paired across. */
function SwissShape() {
  return (
    <span className="grid w-10 grid-cols-2 gap-0.5">
      {Array.from({ length: 6 }, (_, index) => (
        <span
          key={index}
          className={cn('h-1 rounded-full', index % 3 === 0 ? 'bg-action' : 'bg-border')}
        />
      ))}
    </span>
  )
}

function StageShape({ stage, teams, later }: { stage: Stage; teams: number; later: boolean }) {
  const rounds = Math.max(1, Math.ceil(Math.log2(Math.max(2, teams))) - (later ? 1 : 0))
  switch (stage.kind) {
    case 'league':
      return <LeagueShape rows={Math.min(6, Math.max(3, teams / 2))} />
    case 'groups':
      return <GroupsShape groups={stage.groupCount} />
    case 'swiss':
      return <SwissShape />
    case 'knockout':
      return <BracketShape rounds={Math.min(3, stage.rounds ?? rounds)} />
    case 'doubleElimination':
      return (
        <span className="flex flex-col gap-1">
          <BracketShape rounds={Math.min(3, rounds)} />
          <BracketShape rounds={Math.min(2, rounds)} />
        </span>
      )
  }
}

/** The stages of a format, left to right, as a small drawing. */
export function FormatPreview({
  stages,
  teams,
  className,
}: {
  stages: readonly Stage[]
  teams: number
  className?: string
}) {
  return (
    <span aria-hidden="true" className={cn('flex items-center gap-1.5', className)}>
      {stages.map((stage, index) => (
        <span key={stage.id} className="flex items-center gap-1.5">
          {index > 0 ? <ArrowRight className="size-3 text-text-muted" /> : null}
          <StageShape stage={stage} teams={teams} later={index > 0} />
        </span>
      ))}
    </span>
  )
}
