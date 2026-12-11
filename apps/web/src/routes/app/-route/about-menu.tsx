import { type GroupId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CalendarClock, MapPin, Users } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useGroup, useMemberships, useVenues } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { asWeekday } from '@/lib/weekday'
import { aboutTabs } from '../-shared/about-tabs'
import { GroupMark } from '../-shared/group-mark'
import { useRecent } from '../-shared/recent/recent'
import { actionClass, actionIconClass, CardActions, openClass } from './card-actions'

/*
 * The next pelada comes from the same source as the home's. Every tab of the
 * Sobre is one jump away, from the same list as the screen's tabs.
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
        {/* A zoom opened from a hover card would close with it. */}
        <GroupMark group={group} size="sm" zoomable={false} className="size-6 rounded-md text-xs" />
        {group.name}
      </p>
      <ul className="flex flex-col">
        {(group.slots ?? []).map((slot) => {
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
        {aboutTabs.map((tab) => (
          <li key={tab.id}>
            <Link
              to="/app/grupo/$groupId/sobre"
              params={{ groupId }}
              search={tab.id === 'geral' ? {} : { aba: tab.id }}
              data-testid={`nav-about-${tab.id}`}
              className={actionClass}
            >
              <tab.icon aria-hidden="true" className={actionIconClass} />
              <span className="truncate">
                <FormattedMessage id={tab.label} />
              </span>
            </Link>
          </li>
        ))}
      </CardActions>
    </div>
  )
}
