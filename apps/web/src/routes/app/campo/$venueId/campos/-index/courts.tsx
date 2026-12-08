import { type Venue } from '@repo/domain'
import { useIntl } from 'react-intl'
import { CourtsEditor } from '../../../../-shared/places/courts-editor'
import { Section } from '../../../../-shared/screen'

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
