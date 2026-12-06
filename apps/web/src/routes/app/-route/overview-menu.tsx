import { type GroupId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Hash } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { CompareIcon, OverallIcon } from '../-shared/destination-icons'
import { homeSectionLinks, homeSections } from '../-shared/home-sections'
import { actionClass, actionIconClass } from './card-actions'

/**
 * The Resumo card: the group home's sections, each a link that lands on it,
 * then two places the home leads to from its sections' headers: the ranking
 * and the head-to-head. Reads no data, so it ships with the shell instead of
 * loading on open.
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
      <ul className="mt-1 grid grid-cols-2 gap-1 border-t border-border pt-1">
        <li>
          <Link
            to="/app/grupo/$groupId/ranking"
            params={{ groupId }}
            data-testid="nav-overview-ranking"
            className={actionClass}
          >
            <OverallIcon aria-hidden="true" className={actionIconClass} />
            <span className="truncate">
              <FormattedMessage id="nav.card.overview.ranking" />
            </span>
          </Link>
        </li>
        <li>
          <Link
            to="/app/grupo/$groupId/comparar"
            params={{ groupId }}
            data-testid="nav-overview-compare"
            className={actionClass}
          >
            <CompareIcon className={actionIconClass} />
            <span className="truncate">
              <FormattedMessage id="nav.card.overview.compare" />
            </span>
          </Link>
        </li>
      </ul>
    </nav>
  )
}
