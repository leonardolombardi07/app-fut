import { shownVenueMedia, type Venue } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { mediaUrl, thumbnailOf, useVenueMedia } from '@/lib/data'
import { Section } from '../../../-shared/screen'

/** The venue's newest photos, as a strip: nothing when it has none. */
export function Photos({ venue }: { venue: Venue }) {
  const intl = useIntl()
  const media = shownVenueMedia(useVenueMedia(venue.id)).slice(0, 4)
  if (media.length === 0) return null
  return (
    <Section
      title={intl.formatMessage({ id: 'venue.area.media' })}
      action={
        <Link
          to="/app/campo/$venueId/midia"
          params={{ venueId: venue.id }}
          className={buttonClass({ variant: 'ghost', size: 'sm' })}
        >
          <FormattedMessage id="common.seeAll" />
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      }
    >
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="venue-photos">
        {media.map((item) => (
          <li key={item.id} className="min-w-0">
            <Link
              to="/app/campo/$venueId/midia"
              params={{ venueId: venue.id }}
              className="block overflow-hidden rounded-xl"
            >
              <img
                src={mediaUrl(thumbnailOf(item.source))}
                alt={item.caption ?? intl.formatMessage({ id: 'venue.media.untitled' })}
                loading="lazy"
                decoding="async"
                className="aspect-video w-full object-cover"
              />
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  )
}
