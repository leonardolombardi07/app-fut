import { squadOf, type PreviewSide, type Side } from '@repo/domain'
import { ChevronRight } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { dot, versus } from '@/lib/punctuation'
import { type MatchUp } from '../match-up/use-match-up'
import { NextSide } from './next-card'

/** Places still empty on the sides that are known, where lineups are kept at all. */
function missingOf(shown: Record<Side, PreviewSide>): number {
  let missing = 0
  for (const side of [shown.home, shown.away]) {
    if (side.kind !== 'team' || squadOf(side.sheet.lineup).length === 0) continue
    missing += side.sheet.lineup.slots.filter((id) => id === null).length
  }
  return missing
}

/**
 * "Próxima: Verde x quem ganhar · faltam 2" under "Encerrar jogo": one row in
 * the thumb zone that opens the next match's step, so it can be settled while
 * the ball rolls. Read-only for whoever may not run the board: the same
 * picture, and nobody is told about themself (the step is the organizer's).
 */
export function NextRow({
  matchUp,
  onOpen,
  readOnly = false,
}: {
  matchUp: MatchUp
  onOpen: () => void
  readOnly?: boolean
}) {
  const { shown, selected } = matchUp
  const sameTeams = selected?.key === 'rematch'
  const missing = selected?.choice.kind === 'bare' ? 0 : missingOf(shown)
  return (
    <button
      type="button"
      data-testid="next-row-open"
      onClick={onOpen}
      className="flex min-h-12 w-full items-center gap-2 rounded-2xl border-2 border-border px-3 text-left text-sm hover:bg-surface-muted"
    >
      <span className="shrink-0 text-xs font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="nextMatch.next" />
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        {sameTeams ? (
          <span className="truncate font-semibold">
            <FormattedMessage id="nextMatch.sameTeams" />
          </span>
        ) : (
          <>
            <NextSide side={shown.home} />
            <span className="shrink-0 text-text-muted">{versus}</span>
            <NextSide side={shown.away} />
          </>
        )}
        {missing > 0 ? (
          <span className="shrink-0 text-text-muted">
            {dot}
            <FormattedMessage id="nextMatch.short" values={{ count: missing }} />
          </span>
        ) : null}
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
      <span className="sr-only">
        <FormattedMessage id={readOnly ? 'nextRow.see' : 'nextRow.open'} />
      </span>
    </button>
  )
}
