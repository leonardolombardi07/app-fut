import { type Session } from '@repo/domain'
import { CalendarClock } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { lazySheet } from '@/components/ui/sheet'

const editor = lazySheet(() => import('./times-sheet').then((module) => module.TimesSheet))

/** The header's way to when the day is meant to be and when it really was. */
export function TimesButton({ session }: { session: Session }) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton
        label={intl.formatMessage({ id: 'session.times.open' })}
        data-testid="session-times"
        className="sm:size-9 [&>svg]:size-4.5"
        {...editor.intent}
        onClick={() => {
          setOpen(true)
        }}
      >
        <CalendarClock aria-hidden="true" />
      </IconButton>
      <editor.Sheet open={open} onOpenChange={setOpen} session={session} />
    </>
  )
}
