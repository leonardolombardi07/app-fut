import { type Venue } from '@repo/domain'
import { useIntl } from 'react-intl'
import { CourtsEditor } from '../../../../-shared/places/courts-editor'
import { Section } from '../../../../-shared/screen'

/**
 * The venue's courts. Whoever may edit opens a court in place to change it,
 * removes it, or adds one at the end; anyone can read them.
 */
export function Courts({ venue, editable }: { venue: Venue; editable: boolean }) {
  const intl = useIntl()
  const title = intl.formatMessage({ id: 'venue.courts' })
  return (
    <Section title={title}>
      <CourtsEditor
        label={title}
        hideLabel
        testId="venue-courts"
        source={{ kind: 'live', venue, editable }}
      />
    </Section>
  )
}
