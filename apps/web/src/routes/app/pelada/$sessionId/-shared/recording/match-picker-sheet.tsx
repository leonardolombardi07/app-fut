import { type Match, type MatchEvent, type MatchId } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { MatchRow } from '../match-row'

/** A match that can still take events, with its place in the day. */
export type Pickable = { match: Match; number: number }

/**
 * Which match a new event goes to. The one rolling comes first, then the
 * latest: an event is nearly always about what just happened.
 */
export function MatchPickerSheet({
  open,
  onOpenChange,
  matches,
  eventsByMatch,
  onPick,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  matches: readonly Pickable[]
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>
  onPick: (picked: Pickable) => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'matches.pick.title' })}
    >
      <ul className="flex flex-col" data-testid="match-picker">
        {matches.map((pickable) => (
          <li key={pickable.match.id} className="border-b border-border last:border-b-0">
            <button
              type="button"
              data-testid={`pick-match-${pickable.number}`}
              className="-mx-2 flex w-full rounded-xl px-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
              onClick={() => {
                onPick(pickable)
              }}
            >
              <MatchRow
                match={pickable.match}
                number={pickable.number}
                events={eventsByMatch.get(pickable.match.id) ?? []}
              />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

/** Live first, then the most recent: the order the picker lists them in. */
export function pickableMatches(matches: readonly Match[]): Pickable[] {
  return matches
    .map((match, index) => ({ match, number: index + 1 }))
    .filter(({ match }) => match.status !== 'discarded')
    .sort(
      (a, b) =>
        Number(b.match.status === 'live') - Number(a.match.status === 'live') ||
        b.number - a.number,
    )
}
