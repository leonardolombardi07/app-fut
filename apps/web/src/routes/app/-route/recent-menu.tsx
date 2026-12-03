import { type GroupId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { useRecentCompetitions, useRecentSessions, type RecentItem } from '../-shared/recent/recent'
import { RecentRow } from '../-shared/recent/recent-row'

/*
 * The rail cards for Peladas and Campeonatos. Loaded on its own, the first
 * time a card opens: it reads the matches and the hooks behind the home's
 * list, which the shell's first script must not carry.
 */

function List({
  items,
  empty,
  all,
}: {
  items: readonly RecentItem[]
  empty: MessageKey
  all: ReactNode
}) {
  return (
    <div className="flex flex-col">
      {items.length === 0 ? (
        <p className="px-2 pb-2 text-sm text-text-muted">
          <FormattedMessage id={empty} />
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {items.map((item) => (
            <li
              key={item.kind === 'session' ? item.session.id : item.competition.id}
              className="px-2 py-2"
            >
              <RecentRow item={item} density="menu" />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-1 border-t border-border pt-1">{all}</div>
    </div>
  )
}

const allClass =
  'flex min-h-10 items-center justify-center rounded-lg text-sm font-semibold hover:bg-surface-muted'

export function SessionsMenu({ groupId }: { groupId: GroupId }) {
  const items = useRecentSessions(groupId)
  return (
    <List
      items={items}
      empty="recent.sessions.empty"
      all={
        <Link
          to="/app/grupo/$groupId/peladas"
          params={{ groupId }}
          data-testid="nav-sessions-all"
          className={allClass}
        >
          <FormattedMessage id="recent.seeAll" />
        </Link>
      }
    />
  )
}

export function CompetitionsMenu({ groupId }: { groupId: GroupId }) {
  const items = useRecentCompetitions(groupId)
  return (
    <List
      items={items}
      empty="recent.competitions.empty"
      all={
        <Link
          to="/app/grupo/$groupId/campeonatos"
          params={{ groupId }}
          data-testid="nav-competitions-all"
          className={allClass}
        >
          <FormattedMessage id="recent.seeAll" />
        </Link>
      }
    />
  )
}
