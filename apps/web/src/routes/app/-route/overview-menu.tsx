import { type GroupId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Hash } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { homeSectionLinks, homeSections } from '../-shared/home-sections'

/**
 * The Resumo card: the group home's sections, each a link that lands on it.
 * Reads no data, so it ships with the shell instead of loading on open.
 */
export function OverviewMenu({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  return (
    <nav aria-label={intl.formatMessage({ id: 'nav.card.overview.label' })}>
      <ul className="flex flex-col">
        {homeSectionLinks.map(({ section, label }) => (
          <li key={section}>
            <Link
              to="/app/grupo/$groupId"
              params={{ groupId }}
              hash={homeSections[section]}
              data-testid={`nav-overview-${section}`}
              className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm font-semibold hover:bg-surface-muted"
            >
              <Hash aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
              <FormattedMessage id={label} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
