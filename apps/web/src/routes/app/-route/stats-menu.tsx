import { type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage } from 'react-intl'
import { useStanding } from '@/lib/data'
import { playersTabs } from '../-shared/players/tab-items'

/*
 * Loaded on its own (`bottom-nav.tsx`): the Jogadores tab list names a label
 * outside the shell's message areas, and Afinidades needs the viewer's
 * standing. Same list and order as the screen's tabs.
 */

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
              className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
            >
              <tab.icon className="size-4 shrink-0 text-text-muted" />
              <FormattedMessage id={tab.label} />
            </Link>
          </li>
        ))}
    </ul>
  )
}
