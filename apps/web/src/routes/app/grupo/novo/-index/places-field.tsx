import { type Venue, type VenueId } from '@repo/domain'
import { MapPin, Plus, Trash2 } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { ComboboxMenu } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import { dot, space } from '@/lib/punctuation'
import { Section } from '../../../-shared/screen'
import { type DayDraft } from './draft'

/**
 * Where the group plays, asked first: the days below each choose one of these.
 * A place comes from the venues already in the app, or is put there now.
 */
export function PlacesField({
  venues,
  places,
  days,
  showError,
  disabled,
  onAdd,
  onRemove,
  onAddDay,
  onNew,
}: {
  /** Every venue in the app. */
  venues: readonly Venue[]
  /** The group's, in the order they were added. */
  places: readonly Venue[]
  days: readonly DayDraft[]
  showError: boolean
  disabled: boolean
  onAdd: (venueId: VenueId) => void
  onRemove: (venueId: VenueId) => void
  onAddDay: (venueId: VenueId) => void
  /** Open the form for a venue that is not in the app. */
  onNew: () => void
}) {
  const intl = useIntl()
  const unused = venues.filter((venue) => !places.some((place) => place.id === venue.id))
  const first = places.length === 0

  return (
    <Section
      title={intl.formatMessage({ id: 'newGroup.places' })}
      help={intl.formatMessage({ id: 'newGroup.places.help' })}
    >
      {first ? (
        <p
          className={showError ? 'text-sm text-danger' : 'text-sm text-text-muted'}
          role={showError ? 'alert' : undefined}
          data-testid="group-places-empty"
        >
          <FormattedMessage id={showError ? 'newGroup.places.error' : 'newGroup.places.empty'} />
        </p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="group-places">
          {places.map((venue) => {
            const count = days.filter((day) => day.venueId === venue.id).length
            return (
              <li
                key={venue.id}
                className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-surface py-2 pr-2 pl-4"
                data-testid={`group-place-${venue.id}`}
              >
                <MapPin aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{venue.name}</p>
                  <p className="truncate text-sm text-text-muted">
                    <FormattedMessage
                      id="venue.where"
                      values={{ neighborhood: venue.neighborhood, city: venue.city }}
                    />
                    {count === 0 ? null : (
                      <>
                        {dot}
                        <FormattedMessage id="newGroup.places.days" values={{ count }} />
                      </>
                    )}
                  </p>
                  {count === 0 ? (
                    <p
                      className={showError ? 'text-sm text-danger' : 'text-sm text-text-muted'}
                      role={showError ? 'alert' : undefined}
                    >
                      <FormattedMessage
                        id={showError ? 'newGroup.places.noDay.error' : 'newGroup.places.noDay'}
                      />
                    </p>
                  ) : null}
                </div>
                {count === 0 ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="shrink-0 pointer-coarse:min-h-11"
                    disabled={disabled}
                    data-testid="group-place-add-day"
                    onClick={() => {
                      onAddDay(venue.id)
                    }}
                  >
                    <FormattedMessage id="newGroup.places.addDay" />
                    <span className="sr-only">
                      {space}
                      <FormattedMessage
                        id="newGroup.places.addDay.at"
                        values={{ venue: venue.name }}
                      />
                    </span>
                  </Button>
                ) : null}
                <IconButton
                  label={intl.formatMessage(
                    {
                      id: count === 0 ? 'newGroup.places.remove' : 'newGroup.places.removeWithDays',
                    },
                    { venue: venue.name },
                  )}
                  disabled={disabled}
                  data-testid="group-place-remove"
                  onClick={() => {
                    onRemove(venue.id)
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-5" />
                </IconButton>
              </li>
            )
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {unused.length === 0 ? null : (
          <ComboboxMenu
            label={intl.formatMessage({ id: 'newGroup.places.add' })}
            options={unused.map((venue) => ({
              value: venue.id,
              label: venue.name,
              detail: intl.formatMessage(
                { id: 'venue.where' },
                { neighborhood: venue.neighborhood, city: venue.city },
              ),
            }))}
            value={undefined}
            disabled={disabled}
            testId="group-place-add"
            onValueChange={onAdd}
            trigger={
              <Button variant={first ? 'primary' : 'secondary'} data-testid="group-place-add">
                <Plus aria-hidden="true" className="size-4" />
                <FormattedMessage id={first ? 'newGroup.places.add' : 'newGroup.places.another'} />
              </Button>
            }
          />
        )}
        <Button
          variant={first && unused.length === 0 ? 'primary' : 'ghost'}
          disabled={disabled}
          data-testid="group-place-new"
          onClick={onNew}
        >
          <FormattedMessage id="newGroup.places.new" />
        </Button>
      </div>
    </Section>
  )
}
