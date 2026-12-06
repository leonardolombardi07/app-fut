import { type GroupId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CalendarClock, MapPin, Settings, Users } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useGroup, useMemberships, useStanding, useVenues, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { asWeekday } from '@/lib/weekday'
import { seesSettings } from '../-shared/group-tabs'
import { GroupMark } from '../-shared/group-mark'
import { useRecent } from '../-shared/recent/recent'
import { actionClass, actionIconClass, CardActions, openClass } from './card-actions'

/*
 * The Sobre o grupo card, loaded the first time it opens: the essentials
 * (when and where it plays, how many it is, the next pelada), each a way
 * further in. The next pelada comes from the same source as the home's.
 */

const iconClass = 'mt-0.5 size-4 shrink-0 text-text-muted'
const rowClass = 'flex items-start gap-2 px-2 py-1.5 text-sm'
const linkClass = 'underline decoration-border underline-offset-4 hover:decoration-current'

export function AboutMenu({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const format = useFormat()
  const group = useGroup(groupId)
  const venues = useVenues()
  const memberships = useMemberships(groupId)
  const recent = useRecent(groupId)
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  const members = useMemo(
    () => memberships.filter((membership) => membership.role !== 'guest').length,
    [memberships],
  )
  if (!group) return null
  const next =
    recent.status === 'ready'
      ? recent.ordered.find((item) => item.phase !== 'history')?.session
      : undefined
  return (
    <div className="flex flex-col">
      <p className="flex items-center gap-2 px-2 pb-1 font-semibold">
        <GroupMark group={group} size="sm" className="size-6 rounded-md text-xs" />
        {group.name}
      </p>
      <ul className="flex flex-col">
        {group.slots.map((slot) => {
          const venue = venues.find((each) => each.id === slot.venueId)
          return (
            <li key={slot.id} className={rowClass}>
              <MapPin aria-hidden="true" className={iconClass} />
              <span className="min-w-0">
                <FormattedMessage
                  id="group.slot.when"
                  values={{
                    weekday: intl.formatMessage({ id: `weekday.${asWeekday(slot.weekday)}` }),
                    time: slot.startTime,
                  }}
                />
                {venue === undefined ? null : (
                  <>
                    {dot}
                    <Link
                      to="/app/campo/$venueId"
                      params={{ venueId: venue.id }}
                      className={linkClass}
                    >
                      {venue.name}
                    </Link>
                  </>
                )}
              </span>
            </li>
          )
        })}
        <li className={rowClass}>
          <Users aria-hidden="true" className={iconClass} />
          <Link
            to="/app/grupo/$groupId/jogadores"
            params={{ groupId }}
            data-testid="nav-about-members"
            className={linkClass}
          >
            <FormattedMessage id="nav.card.about.members" values={{ count: members }} />
          </Link>
        </li>
        <li className={rowClass}>
          <CalendarClock aria-hidden="true" className={iconClass} />
          {recent.status === 'loading' ? (
            <span className="mt-1 h-3 w-32 animate-pulse rounded bg-surface-muted" />
          ) : next === undefined ? (
            <span className="text-text-muted">
              <FormattedMessage id="nav.card.about.noNext" />
            </span>
          ) : (
            <span>
              <span className="text-text-muted">
                <FormattedMessage id="nav.card.about.next" />
              </span>
              {dot}
              <Link
                to="/app/pelada/$sessionId"
                params={{ sessionId: next.id }}
                data-testid="nav-about-next"
                className={linkClass}
              >
                <FormattedMessage
                  id="recent.when"
                  values={{ day: format.shortDay(next.startsAt), time: format.time(next.startsAt) }}
                />
              </Link>
            </span>
          )}
        </li>
      </ul>
      <CardActions
        label={intl.formatMessage({ id: 'nav.card.about.actions' })}
        open={
          <Link
            to="/app/grupo/$groupId/sobre"
            params={{ groupId }}
            data-testid="nav-about-open"
            className={openClass}
          >
            <FormattedMessage id="nav.card.about.open" />
          </Link>
        }
      >
        <li>
          <Link
            to="/app/grupo/$groupId/sobre"
            params={{ groupId }}
            search={{ aba: 'locais' }}
            data-testid="nav-about-places"
            className={actionClass}
          >
            <MapPin aria-hidden="true" className={actionIconClass} />
            <span className="truncate">
              <FormattedMessage id="group.tab.places" />
            </span>
          </Link>
        </li>
        {/* As on the page: who may change none of it does not see the tab. */}
        {seesSettings(can) ? (
          <li>
            <Link
              to="/app/grupo/$groupId/sobre"
              params={{ groupId }}
              search={{ aba: 'ajustes' }}
              data-testid="nav-about-settings"
              className={actionClass}
            >
              <Settings aria-hidden="true" className={actionIconClass} />
              <span className="truncate">
                <FormattedMessage id="group.tab.settings" />
              </span>
            </Link>
          </li>
        ) : null}
      </CardActions>
    </div>
  )
}
