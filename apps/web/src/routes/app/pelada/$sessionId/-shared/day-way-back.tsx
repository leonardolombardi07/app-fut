import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { reinstateSession, reopenSession } from '@/lib/data'

/*
 * The way back from finishing or calling a day off: the opposite action in
 * sight, where the day's state shows (architecture.md section 19). Neither
 * asks first: each is undone by the action it reverses, and neither moves
 * money.
 */

/** A finished day played again, to add a match or put one right. */
export function ReopenDay({ sessionId }: { sessionId: string }) {
  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="secondary"
        fullWidth
        data-testid="session-reopen"
        onClick={() => {
          void reopenSession({ sessionId })
        }}
      >
        <FormattedMessage id="session.reopen" />
      </Button>
      <p className="text-center text-sm text-text-muted">
        <FormattedMessage id="session.reopen.hint" />
      </p>
    </div>
  )
}

/** A called-off day back on the schedule, with the answers it had. */
export function ReinstateDay({ sessionId }: { sessionId: string }) {
  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="secondary"
        fullWidth
        data-testid="session-reinstate"
        onClick={() => {
          void reinstateSession({ sessionId })
        }}
      >
        <FormattedMessage id="session.reinstate" />
      </Button>
      <p className="text-center text-sm text-text-muted">
        <FormattedMessage id="session.reinstate.hint" />
      </p>
    </div>
  )
}
