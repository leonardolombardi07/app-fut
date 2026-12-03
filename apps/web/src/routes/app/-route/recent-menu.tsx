import { type GroupId, type Match } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { Check, UserRound } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { keyOf, useFacts, useRecent, type RecentItem } from '../-shared/recent/recent'
import { RecentRow } from '../-shared/recent/recent-row'
import { RecentSkeleton } from '../-shared/recent/recent-skeleton'
import { actionClass, actionIconClass, CardActions, openClass } from './card-actions'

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
  label,
  actions,
  all,
}: {
  items: readonly RecentItem[] | undefined
  matches: readonly Match[]
  empty: MessageKey
  /** Names the actions for screen readers. */
  label: string
  actions: ReactNode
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
      <CardActions label={label} open={all}>
        {actions}
      </CardActions>
    </div>
  )
}

const none: readonly RecentItem[] = []
const noMatches: readonly Match[] = []

export function SessionsMenu({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const recent = useRecent(groupId)
  return (
    <List
      label={intl.formatMessage({ id: 'nav.card.sessions.actions' })}
      /* Shortcuts into the list already filtered, through the list's own address. */
      actions={
        <>
          <li>
            <Link
              to="/app/grupo/$groupId/peladas"
              params={{ groupId }}
              search={{ minhas: true }}
              data-testid="nav-sessions-mine"
              className={actionClass}
            >
              <UserRound aria-hidden="true" className={actionIconClass} />
              <span className="truncate">
                <FormattedMessage id="nav.card.sessions.mine" />
              </span>
            </Link>
          </li>
          <li>
            <Link
              to="/app/grupo/$groupId/peladas"
              params={{ groupId }}
              search={{ mostrar: 'past' }}
              data-testid="nav-sessions-past"
              className={actionClass}
            >
              <Check aria-hidden="true" className={actionIconClass} />
              <span className="truncate">
                <FormattedMessage id="nav.card.sessions.past" />
              </span>
            </Link>
          </li>
        </>
      }
      items={recent.status === 'ready' ? recent.sessions : undefined}
      matches={recent.status === 'ready' ? recent.matches : noMatches}
      empty="recent.sessions.empty"
      all={
        <Link
          to="/app/grupo/$groupId/peladas"
          params={{ groupId }}
          data-testid="nav-sessions-all"
          className={openClass}
        >
          <FormattedMessage id="recent.seeAll" />
        </Link>
      }
    />
  )
}

export function CompetitionsMenu({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const recent = useRecent(groupId)
  return (
    <List
      label={intl.formatMessage({ id: 'nav.card.competitions.actions' })}
      actions={
        <>
          <li>
            <Link
              to="/app/grupo/$groupId/campeonatos"
              params={{ groupId }}
              search={{ meus: true }}
              data-testid="nav-competitions-mine"
              className={actionClass}
            >
              <UserRound aria-hidden="true" className={actionIconClass} />
              <span className="truncate">
                <FormattedMessage id="nav.card.competitions.mine" />
              </span>
            </Link>
          </li>
          <li>
            <Link
              to="/app/grupo/$groupId/campeonatos"
              params={{ groupId }}
              search={{ mostrar: 'finished' }}
              data-testid="nav-competitions-finished"
              className={actionClass}
            >
              <Check aria-hidden="true" className={actionIconClass} />
              <span className="truncate">
                <FormattedMessage id="nav.card.competitions.finished" />
              </span>
            </Link>
          </li>
        </>
      }
      items={recent.status === 'ready' ? recent.competitions : undefined}
      matches={recent.status === 'ready' ? recent.matches : noMatches}
      empty="recent.competitions.empty"
      all={
        <Link
          to="/app/grupo/$groupId/campeonatos"
          params={{ groupId }}
          data-testid="nav-competitions-all"
          className={openClass}
        >
          <FormattedMessage id="recent.seeAll" />
        </Link>
      }
    />
  )
}
