import { type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ArrowUpDown } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { useStanding } from '@/lib/data'
import { playersTabs } from '../-shared/players/tab-items'

/*
 * Loaded on its own (`bottom-nav.tsx`): the Jogadores tab list names a label
 * outside the shell's message areas, and Afinidades needs the viewer's
 * standing. Same list and order as the screen's tabs, then the one page
 * Jogadores has below it.
 */

const rowClass =
  'flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'
const iconClass = 'size-4 shrink-0 text-text-muted'

export function StatsMenu({ groupId, viewerId }: { groupId: GroupId; viewerId: PlayerId }) {
  const { can } = useStanding(groupId, viewerId)
  const seesTies = can('ties.view')
  return (
    <ul className="flex flex-col">
      {playersTabs
        .filter((tab) => seesTies || tab.ties !== true)
        .map((tab) => (
          <li key={tab.value}>
            <Link
              to="/app/grupo/$groupId/jogadores"
              params={{ groupId }}
              search={tab.value === 'elenco' ? {} : { aba: tab.value }}
              data-testid={`nav-stats-${tab.value}`}
              className={rowClass}
            >
              <tab.icon className={iconClass} />
              <FormattedMessage id={tab.label} />
            </Link>
          </li>
        ))}
      <li className="mt-1 border-t border-border pt-1">
        <Link
          to="/app/grupo/$groupId/jogadores/evolucao"
          params={{ groupId }}
          data-testid="nav-stats-moves"
          className={rowClass}
        >
          <ArrowUpDown aria-hidden="true" className={iconClass} />
          <FormattedMessage id="nav.card.roster.moves" />
        </Link>
      </li>
    </ul>
  )
}
