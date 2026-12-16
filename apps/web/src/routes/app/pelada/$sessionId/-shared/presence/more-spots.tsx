import { type Session } from '@repo/domain'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { setSessionCapacity } from '@/lib/data'

/**
 * Where people wait, the organizer opens places right there: one more, or
 * enough for everyone waiting. Who waits is derived from the limit, so the
 * first in line move onto the list as soon as it is raised.
 */
export function MoreSpots({
  session,
  capacity,
  waiting,
}: {
  session: Session
  capacity: number
  /** How many wait, the filter aside. */
  waiting: number
}) {
  const intl = useIntl()
  const [sending, setSending] = useState(false)

  function raise(to: number): void {
    setSending(true)
    void setSessionCapacity({ sessionId: session.id, capacity: to }).then(() => {
      setSending(false)
    })
  }

  return (
    <div
      className="flex flex-col gap-2 rounded-xl border border-border p-3"
      data-testid="participants-more-spots"
    >
      <p className="text-sm text-text-muted">
        <FormattedMessage id="participants.spots.limit" values={{ capacity }} />
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          className="max-md:min-h-11"
          disabled={sending}
          aria-label={intl.formatMessage({ id: 'participants.spots.one.label' })}
          data-testid="participants-spots-one"
          onClick={() => {
            raise(capacity + 1)
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          <FormattedMessage id="participants.spots.one" />
        </Button>
        {waiting > 1 ? (
          <Button
            size="sm"
            className="max-md:min-h-11"
            disabled={sending}
            data-testid="participants-spots-all"
            onClick={() => {
              raise(capacity + waiting)
            }}
          >
            <FormattedMessage id="participants.spots.all" values={{ count: waiting }} />
          </Button>
        ) : null}
      </div>
    </div>
  )
}
