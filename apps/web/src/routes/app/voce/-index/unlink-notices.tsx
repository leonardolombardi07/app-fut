import { PersonId, type PlayerId } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { useFormat } from '@/lib/format'
import { useGroups, useUnlinkNotices } from '@/lib/data'
import { Section } from '../../-shared/screen'

/**
 * An organizer undid one of the person's links (a profile sent to the wrong
 * person, within its 30 days): their Voce says so for the weeks after, from
 * the group's own log line, so it never goes unnoticed. Nothing to dismiss.
 */
export function UnlinkNotices({ accountId }: { accountId: PlayerId }) {
  const intl = useIntl()
  const format = useFormat()
  const notices = useUnlinkNotices(PersonId.parse(accountId))
  const groups = useGroups()
  if (notices.length === 0) return null
  return (
    <Section
      title={intl.formatMessage({ id: 'link.notice.title' })}
      help={intl.formatMessage({ id: 'link.notice.help' })}
    >
      <ul className="flex flex-col gap-2" data-testid="you-unlink-notices">
        {notices.map((line) => {
          const group = groups.find((each) => each.id === line.groupId)
          const date = format.date(line.at)
          return (
            <li key={line.id}>
              <Card data-testid={`you-unlink-notice-${line.id}`}>
                {group === undefined ? (
                  <FormattedMessage id="link.notice.row.unknown" values={{ date }} />
                ) : (
                  <FormattedMessage id="link.notice.row" values={{ group: group.name, date }} />
                )}
              </Card>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
