import { sideNow, squadOf, type Match, type MatchEvent, type PlayerId } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import {
  ShootoutFlow,
  type ShootoutDefaults,
} from '../../../../-shared/match/deciders/shootout-flow'
import { type Squad } from '../../../../-shared/use-squad'

/**
 * "Decidir nos penaltis" over a level match already ended, under a draw rule
 * that does not ask at the whistle: the shoot-out board in a bottom sheet on
 * a phone, a sidebar from a tablet up. Once it is decided, the next match's
 * resolver sees a winner, who stays.
 */
export function DecideSheet({
  open,
  onOpenChange,
  match,
  events,
  squad,
  defaults,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  defaults: ShootoutDefaults
}) {
  const intl = useIntl()
  const home = sideNow(match, events, 'home')
  const away = sideNow(match, events, 'away')
  function peopleOf(team: NonNullable<typeof home>): readonly PlayerId[] {
    const members = squadOf(team.lineup)
    return members.length > 0 ? members : squad.poolIds
  }
  function close(): void {
    onOpenChange(false)
  }
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      title={intl.formatMessage({ id: 'shootout.decide' })}
      testId="decide-sheet"
    >
      {open && home && away ? (
        <div className="@container/play">
          <ShootoutFlow
            match={match}
            events={events}
            teams={{ home, away }}
            people={{ home: peopleOf(home), away: peopleOf(away) }}
            squad={squad}
            defaults={defaults}
            ownHeader
            finish={{ label: 'close', onFinish: close }}
            onBack={close}
          />
        </div>
      ) : null}
    </Sheet>
  )
}
