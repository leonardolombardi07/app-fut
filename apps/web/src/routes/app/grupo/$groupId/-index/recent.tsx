import { type GroupId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { type RecentItem } from '../../../-shared/recent/recent'
import { RecentRow } from '../../../-shared/recent/recent-row'

const allClass =
  'inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 md:min-h-9'

/**
 * The group's latest peladas and championships, upcoming ones included. The
 * pelada being played or coming next leads in its own card (its answer is the
 * first thing anyone comes to do); the others follow in one list, ongoing,
 * then upcoming, then played. Where the column is wide the lead card and the
 * list sit side by side.
 */
export function Recent({
  groupId,
  items,
  children,
}: {
  groupId: GroupId
  items: readonly RecentItem[]
  /** The lead pelada's card, when there is one. */
  children: ReactNode
}) {
  const lead = children !== null && children !== undefined
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @2xl:items-start">
        {children}
        {items.length === 0 ? null : (
          <Card
            className={cn('flex flex-col p-0', !lead && '@2xl:col-span-2')}
            data-testid="home-recent"
          >
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li
                  key={item.kind === 'session' ? item.session.id : item.competition.id}
                  className="px-4 py-3"
                >
                  <RecentRow item={item} />
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-x-5 border-t border-border px-4 py-1">
              <Link to="/app/grupo/$groupId/peladas" params={{ groupId }} className={allClass}>
                <FormattedMessage id="home.recent.allSessions" />
              </Link>
              <Link to="/app/grupo/$groupId/campeonatos" params={{ groupId }} className={allClass}>
                <FormattedMessage id="home.recent.allCompetitions" />
              </Link>
            </div>
          </Card>
        )}
      </div>
    </div>
  )
}
