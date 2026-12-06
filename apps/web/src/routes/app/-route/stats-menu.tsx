import { type GroupId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import {
  CompareIcon,
  OverallIcon,
  PlayersIcon,
  StatsHighlightsIcon,
  StatsMeIcon,
  StatsOverviewIcon,
  StatsRankingsIcon,
  StatsTableIcon,
} from '../-shared/destination-icons'

/*
 * The Jogadores screen's views, by their address: the roster, then the numbers. Listed here rather than imported
 * from the screen, which would pull the whole screen into every page's first
 * script.
 */
const iconClass = 'size-4 shrink-0 text-text-muted'

const tabs: readonly {
  aba: 'elenco' | 'geral' | 'voce' | 'duelo' | 'destaques' | 'rankings' | 'tabela'
  label: MessageKey
  icon: ReactNode
}[] = [
  {
    aba: 'elenco',
    label: 'roster.view',
    icon: <PlayersIcon aria-hidden="true" className={iconClass} />,
  },
  {
    aba: 'geral',
    label: 'stats.tab.overview',
    icon: <StatsOverviewIcon aria-hidden="true" className={iconClass} />,
  },
  {
    aba: 'voce',
    label: 'stats.tab.me',
    icon: <StatsMeIcon aria-hidden="true" className={iconClass} />,
  },
  { aba: 'duelo', label: 'stats.tab.duel', icon: <CompareIcon className={iconClass} /> },
  {
    aba: 'destaques',
    label: 'stats.tab.highlights',
    icon: <StatsHighlightsIcon aria-hidden="true" className={iconClass} />,
  },
  {
    aba: 'rankings',
    label: 'stats.tab.rankings',
    icon: <StatsRankingsIcon aria-hidden="true" className={iconClass} />,
  },
  {
    aba: 'tabela',
    label: 'stats.tab.table',
    icon: <StatsTableIcon aria-hidden="true" className={iconClass} />,
  },
]

/** Straight to one view of the group's Jogadores, from the rail. */
export function StatsMenu({ groupId }: { groupId: GroupId }) {
  return (
    <ul className="flex flex-col">
      {tabs.map((tab) => (
        <li key={tab.aba}>
          <Link
            to="/app/grupo/$groupId/jogadores"
            params={{ groupId }}
            search={tab.aba === 'elenco' ? {} : { aba: tab.aba }}
            data-testid={`nav-stats-${tab.aba}`}
            className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm font-semibold hover:bg-surface-muted"
          >
            {tab.icon}
            <FormattedMessage id={tab.label} />
          </Link>
        </li>
      ))}
      {/* Not a tab: the overall of each one, of all time, on a page of its own. */}
      <li className="mt-1 border-t border-border pt-1">
        <Link
          to="/app/grupo/$groupId/ranking"
          params={{ groupId }}
          data-testid="nav-stats-overall"
          className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm font-semibold hover:bg-surface-muted"
        >
          <OverallIcon aria-hidden="true" className={iconClass} />
          <FormattedMessage id="stats.overall.link" />
        </Link>
      </li>
    </ul>
  )
}
