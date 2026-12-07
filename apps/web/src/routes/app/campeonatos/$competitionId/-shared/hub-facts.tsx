import {
  GroupId,
  competitionPlaces,
  placeCourts,
  presetIds,
  type Competition,
  type Venue,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CalendarDays, ChevronDown, Globe, MapPin, Pencil, Workflow } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Popover } from '@/components/ui/popover'
import { cn } from '@/lib/cn'
import { useMemberships, useViewer } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { PlacesSummary } from '../../../-shared/places/places-summary'
import { DatesSheet } from './dates-sheet'
import { useDatesText } from './dates-text'

/* A finger gets the 44px it needs without the header's line growing. */
const coarse =
  'relative pointer-coarse:after:absolute pointer-coarse:after:-inset-y-3.5 pointer-coarse:after:inset-x-0'
const focus = 'rounded-sm focus-visible:outline-2 focus-visible:outline-action'

/**
 * Whether the viewer organizes the championship: an admin of its group. The
 * same rule as the hub's `useManages`, read here so the hub passes nothing
 * more down (it imports this file).
 */
function useMayEdit(competition: Competition): boolean {
  const viewer = useViewer()
  const memberships = useMemberships(competition.groupId ?? GroupId.parse('none'))
  return (
    competition.groupId !== undefined &&
    memberships.some((row) => row.playerId === viewer.playerId && row.role === 'admin')
  )
}

/**
 * The line under a championship's name (C14.13). Its status always shows. On
 * a narrow header the rest (format, places, dates, the public page) sits
 * behind one "Detalhes" control, so nothing is cut to an ellipsis; from
 * `@3xl/hub` it reads inline, where there is room for it. For an organizer
 * the dates are a control that opens the dates sheet (C16.16), as a pelada's
 * date is changed from its header; for everyone else they are text.
 */
export function HubFacts({
  competition,
  venues,
}: {
  competition: Competition
  venues: readonly Venue[]
}) {
  const intl = useIntl()
  const preset = presetIds.find((id) => id === competition.preset)
  const places = competitionPlaces(competition)
  const listed = placeCourts(venues, places)
  const dates = useDatesText(competition).range
  const mayEdit = useMayEdit(competition)
  const [editingDates, setEditingDates] = useState(false)
  const editLabel = intl.formatMessage({ id: 'championship.dates.edit' })
  const detailsLabel = intl.formatMessage({ id: 'championship.details' })

  return (
    <div
      className="col-start-1 row-start-2 flex min-h-5 min-w-0 items-center gap-2 text-xs text-text-muted @lg/hub:col-span-3"
      data-testid="hub-facts"
    >
      <Badge tone={competition.status === 'finished' ? 'neutral' : 'positive'} className="shrink-0">
        <FormattedMessage id={`competitions.status.${competition.status}`} />
      </Badge>

      {/* Narrow: one control that opens all of it. */}
      <span className="@3xl/hub:hidden">
        <Popover
          align="start"
          title={intl.formatMessage({ id: 'championship.details.title' })}
          trigger={
            <button
              type="button"
              data-testid="hub-details"
              className={cn(
                'inline-flex items-center gap-0.5 font-semibold text-text hover:underline',
                coarse,
                focus,
              )}
            >
              {detailsLabel}
              <ChevronDown aria-hidden="true" className="size-3.5" />
            </button>
          }
        >
          <dl className="flex flex-col gap-3 text-sm" data-testid="hub-details-list">
            {preset ? (
              <Fact
                icon={<Workflow />}
                term={intl.formatMessage({ id: 'championship.area.format' })}
              >
                <FormattedMessage id={`preset.${preset}.name`} />
              </Fact>
            ) : null}
            {listed.length > 0 ? (
              <Fact icon={<MapPin />} term={intl.formatMessage({ id: 'places.title' })}>
                <ul className="flex flex-col gap-1">
                  {listed.map(({ venue, courts }) => (
                    <li key={venue.id}>
                      <Link
                        to="/app/campo/$venueId"
                        params={{ venueId: venue.id }}
                        className={cn('font-semibold hover:underline', focus)}
                      >
                        {venue.name}
                      </Link>
                      {courts.length > 0 ? (
                        <span className="text-text-muted">
                          {dot}
                          {intl.formatList(
                            courts.map((court) => court.name),
                            { type: 'conjunction' },
                          )}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </Fact>
            ) : null}
            <Fact icon={<CalendarDays />} term={intl.formatMessage({ id: 'championship.dates' })}>
              {dates}
              {mayEdit ? (
                <button
                  type="button"
                  data-testid="hub-details-dates-edit"
                  className={cn(
                    'mt-1 flex min-h-11 items-center gap-1 font-semibold text-action hover:underline',
                    focus,
                  )}
                  onClick={() => {
                    setEditingDates(true)
                  }}
                >
                  <Pencil aria-hidden="true" className="size-3.5" />
                  {editLabel}
                </button>
              ) : null}
            </Fact>
            <Fact icon={<Globe />} term={intl.formatMessage({ id: 'championship.details.public' })}>
              <Link
                to="/c/$address"
                params={{ address: competition.slug ?? competition.id }}
                data-testid="hub-details-public"
                className={cn('font-semibold underline', focus)}
              >
                <FormattedMessage id="competition.public.open" />
              </Link>
            </Fact>
          </dl>
        </Popover>
      </span>

      {/* Wide: the same facts in one line, the places apart so "+1" is never cut off. */}
      <span className="hidden min-w-0 items-center @3xl/hub:flex">
        {preset ? (
          <span className="min-w-0 truncate">
            <FormattedMessage id={`preset.${preset}.name`} />
          </span>
        ) : null}
        {listed.length > 0 ? (
          <>
            {preset ? <span className="whitespace-pre">{dot}</span> : null}
            <PlacesSummary places={places} venues={venues} main="main" />
          </>
        ) : null}
        <span className="whitespace-pre">{dot}</span>
        {mayEdit ? (
          <button
            type="button"
            data-testid="hub-dates"
            className={cn(
              'inline-flex shrink-0 items-center gap-1 whitespace-nowrap hover:text-text hover:underline',
              coarse,
              focus,
            )}
            onClick={() => {
              setEditingDates(true)
            }}
          >
            {dates}
            <Pencil aria-hidden="true" className="size-3" />
            <span className="sr-only">{editLabel}</span>
          </button>
        ) : (
          <span className="shrink-0 whitespace-nowrap" data-testid="hub-dates">
            {dates}
          </span>
        )}
      </span>
      {mayEdit ? (
        <DatesSheet open={editingDates} onOpenChange={setEditingDates} competition={competition} />
      ) : null}
    </div>
  )
}

function Fact({ icon, term, children }: { icon: ReactNode; term: string; children: ReactNode }) {
  return (
    <div className="flex gap-2">
      <span aria-hidden="true" className="mt-0.5 shrink-0 text-text-muted [&>svg]:size-4">
        {icon}
      </span>
      <div className="flex min-w-0 flex-col">
        <dt className="text-xs text-text-muted">{term}</dt>
        <dd className="min-w-0 break-words">{children}</dd>
      </div>
    </div>
  )
}
