import { type Session } from '@repo/domain'
import { Share2 } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { lazySheet } from '@/components/ui/sheet'

const { Sheet: DayShareSheet, intent } = lazySheet(() =>
  import('./session-share-sheet').then((module) => module.SessionShareSheet),
)

/**
 * Shares the pelada from every one of its areas: a sheet where whoever shares
 * picks what of the day goes in the message (its table, last matches and
 * leaders) and sends it to WhatsApp. A day with nothing played yet shares its
 * invite, as before.
 */
export function ShareSession({ session }: { session: Session }) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton
        label={intl.formatMessage({ id: 'session.share.label' })}
        data-testid="session-share"
        className="sm:size-9 [&>svg]:size-4.5"
        {...intent}
        onClick={() => {
          setOpen(true)
        }}
      >
        <Share2 aria-hidden="true" />
      </IconButton>
      <DayShareSheet open={open} onOpenChange={setOpen} session={session} />
    </>
  )
}
