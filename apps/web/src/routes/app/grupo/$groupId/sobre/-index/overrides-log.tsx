import { displayName, type GroupId } from '@repo/domain'
import { Suspense } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { coreSubject, useHistoryPages, usePlayers } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { HistoryMore } from '../../../../-shared/history-more'
import { Section } from '../../../../-shared/screen'
import { Bar } from '../../../../-shared/screen-skeleton'

/** Every time an organizer let someone in although the entry policy said no. Trust: base register. */
export function OverridesLog({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  return (
    <Section
      title={intl.formatMessage({ id: 'settings.overrides.title' })}
      help={intl.formatMessage({ id: 'settings.overrides.description' })}
    >
      <Suspense fallback={<OverridesSkeleton />}>
        <Overrides groupId={groupId} />
      </Suspense>
    </Section>
  )
}

/** The log from the group's served history, newest first, a page at a time. */
function Overrides({ groupId }: { groupId: GroupId }) {
  const format = useFormat()
  const pages = useHistoryPages('overrides', groupId)
  const players = usePlayers([coreSubject(groupId)])

  if (pages.rows.length === 0) {
    return (
      <p className="text-sm font-semibold">
        <FormattedMessage id="settings.overrides.empty" />
      </p>
    )
  }
  return (
    <>
      <ul className="divide-y divide-border" data-testid="overrides-log">
        {pages.rows.map((override) => {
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
      <HistoryMore pages={pages} testId="overrides-log" />
    </>
  )
}

/** Two rows shaped like the log's, while its first page comes. */
function OverridesSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3 py-2" data-testid="overrides-loading">
      <Bar className="h-4 w-2/3" />
      <Bar className="h-3 w-1/4" />
      <Bar className="h-4 w-1/2" />
      <Bar className="h-3 w-1/4" />
    </div>
  )
}
