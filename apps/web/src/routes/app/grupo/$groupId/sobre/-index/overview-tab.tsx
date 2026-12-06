import { type Group } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Section } from '../../../../-shared/screen'
import { EntryPolicySummary } from './entry-policy'
import { HowWePlay } from './how-we-play'
import { LedgerSettings } from './ledger-settings'
import { Organizers } from './organizers'
import { type Can } from '../../../../-shared/group-tabs'
import { UsualDays } from './usual-days'

const linkClass = 'text-sm font-semibold text-action underline-offset-4 hover:underline'

/**
 * What everyone in the group should know about it: when and where it plays,
 * on which courts, what it costs, how the next match is decided, who runs it,
 * what it takes to join and what members see of the caixa. An organizer
 * changes each of these in place, each gated by its own permission; a member
 * reads the same page.
 */
export function OverviewTab({ group, can }: { group: Group; can: Can }) {
  const intl = useIntl()

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start lg:gap-x-10 2xl:grid-cols-3">
      <UsualDays
        group={group}
        editable={can('group.edit')}
        title={intl.formatMessage({ id: 'group.overview.when' })}
        footer={
          <Link to="." search={{ aba: 'locais' }} className={linkClass}>
            <FormattedMessage id="group.overview.seePlaces" />
          </Link>
        }
      />

      <HowWePlay group={group} can={can} />

      <Organizers group={group} editable={can('roster.edit')} />

      <Section
        title={intl.formatMessage({ id: 'settings.entry.title' })}
        action={
          can('policy.edit') ? (
            <Link to="." search={{ aba: 'ajustes' }} className={linkClass} data-testid="entry-edit">
              <FormattedMessage id="group.overview.editEntry" />
            </Link>
          ) : null
        }
      >
        <EntryPolicySummary group={group} />
      </Section>

      <Section title={intl.formatMessage({ id: 'ledger.settings.title' })}>
        <LedgerSettings group={group} editable={can('ledger.edit')} />
      </Section>
    </div>
  )
}
