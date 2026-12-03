import { type GroupId, type Match } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { keyOf, useFacts, useRecent, type RecentItem } from '../-shared/recent/recent'
import { RecentRow } from '../-shared/recent/recent-row'
import { RecentSkeleton } from '../-shared/recent/recent-skeleton'

/*
 * The rail cards for Peladas and Campeonatos. Loaded on its own, the first
 * time a card opens: it reads the matches and the hooks behind the home's
 * list, which the shell's first script must not carry. Same source, same
 * order and same skeleton as the home's list (`useRecent`).
 */

function List({
  items,
  matches,
  empty,
  all,
}: {
  items: readonly RecentItem[] | undefined
  matches: readonly Match[]
  empty: MessageKey
  all: ReactNode
}) {
  const facts = useFacts(items ?? none, matches)
  if (items === undefined) return <RecentSkeleton density="menu" />
  return (
    <div className="flex flex-col">
      {items.length === 0 ? (
        <p className="px-2 pb-2 text-sm text-text-muted">
          <FormattedMessage id={empty} />
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {items.map((item) => (
            <li key={keyOf(item)} className="px-2 py-2">
              <RecentRow item={item} facts={facts.get(keyOf(item))} density="menu" />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-1 border-t border-border pt-1">{all}</div>
    </div>
  )
}

const none: readonly RecentItem[] = []
const noMatches: readonly Match[] = []

const allClass =
  'flex min-h-10 items-center justify-center rounded-lg text-sm font-semibold hover:bg-surface-muted'

export function SessionsMenu({ groupId }: { groupId: GroupId }) {
  const recent = useRecent(groupId)
  return (
    <List
      items={recent.status === 'ready' ? recent.sessions : undefined}
      matches={recent.status === 'ready' ? recent.matches : noMatches}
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
  const recent = useRecent(groupId)
  return (
    <List
      items={recent.status === 'ready' ? recent.competitions : undefined}
      matches={recent.status === 'ready' ? recent.matches : noMatches}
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
