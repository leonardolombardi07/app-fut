import { type CourtSplit, type Session } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { useFormat } from '@/lib/format'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { type SessionDay } from '../../-shared/use-session-day'

/**
 * What splitting the court would charge, before the organizer records it: the
 * part each payer owes, and who is left out of it and why (C20.5). Money: base
 * register.
 */
export function CourtSplitPreview({
  session,
  split,
  squad,
}: {
  session: Session
  split: CourtSplit
  squad: SessionDay['squad']
}) {
  const intl = useIntl()
  const format = useFormat()
  const present = split.payers.length + split.leftOut.length
  const leftOutTitle = intl.formatMessage(
    { id: 'wrap.split.leftOut.title' },
    { count: split.leftOut.length },
  )

  return (
    <div className="flex flex-col gap-2" data-testid="wrap-split-preview">
      <p className="text-sm text-text-muted">
        {split.payers.length === 0 ? (
          <FormattedMessage
            id="wrap.split.nobody"
            values={{ cost: format.money(session.courtCost), count: present }}
          />
        ) : split.leftOut.length === 0 ? (
          <FormattedMessage
            id="wrap.split.description"
            values={{
              cost: format.money(session.courtCost),
              count: present,
              share: format.money(split.each),
            }}
          />
        ) : (
          <FormattedMessage
            id="wrap.split.descriptionPot"
            values={{
              count: split.payers.length,
              share: format.money(split.each),
              pot: format.money(split.pot),
            }}
          />
        )}
      </p>
      {split.leftOut.length === 0 ? null : (
        <div className="flex flex-col gap-1" data-testid="wrap-split-left-out">
          <div className="flex items-center gap-1">
            <p className="text-sm font-semibold">{leftOutTitle}</p>
            <FieldHelp
              label={leftOutTitle}
              help={intl.formatMessage({ id: 'wrap.split.leftOut.help' })}
            />
          </div>
          <ul className="flex flex-col">
            {split.leftOut.map(({ playerId, reason }) => {
              const person = squad.byId.get(playerId)
              return (
                <li key={playerId} className="flex min-h-11 items-center gap-2">
                  {person === undefined ? null : (
                    <PlayerAvatar player={person.player} size="sm" />
                  )}
                  <span className="min-w-0 flex-1 truncate">
                    {person?.name ?? intl.formatMessage({ id: 'wrap.split.leftOut.unknown' })}
                  </span>
                  <span className="text-sm text-text-muted">
                    <FormattedMessage id={`billing.${reason}`} />
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
