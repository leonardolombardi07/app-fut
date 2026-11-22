import { displayName, type GroupId } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { useOverrides, usePlayers } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { Section } from '../../../../-shared/screen'

/** Every time an organizer let someone in although the entry policy said no. Trust: base register. */
export function OverridesLog({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const format = useFormat()
  const overrides = useOverrides(groupId)
  const players = usePlayers()
  const newestFirst = [...overrides].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <Section title={intl.formatMessage({ id: 'settings.overrides.title' })}>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="settings.overrides.description" />
      </p>
      {newestFirst.length === 0 ? (
        <p className="text-sm font-semibold">
          <FormattedMessage id="settings.overrides.empty" />
        </p>
      ) : (
        <ul className="divide-y divide-border" data-testid="overrides-log">
          {newestFirst.map((override) => {
            const player = players.get(override.playerId)
            const by = players.get(override.by)
            if (!player || !by) return null
            return (
              <li key={override.id} className="py-2">
                <p className="font-semibold">
                  <FormattedMessage
                    id="settings.overrides.row"
                    values={{ by: displayName(by), player: displayName(player) }}
                  />
                </p>
                <p className="text-sm text-text-muted">{format.day(override.at)}</p>
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}
