import { type Player } from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { useContacts } from '@/lib/data'
import { Section } from '../screen'
import { ContactLinks } from './contact-links'

/** Only the channels the player shares with the viewer; never for a minor. */
export function ContactCard({ player }: { player: Player }) {
  const intl = useIntl()
  const ids = useMemo(() => [player.id], [player.id])
  const links = useContacts(ids).get(player.id) ?? []
  if (links.length === 0) return null
  return (
    <Section title={intl.formatMessage({ id: 'contact.title' })}>
      <Card data-testid="profile-contact">
        <ContactLinks links={links} />
      </Card>
    </Section>
  )
}
