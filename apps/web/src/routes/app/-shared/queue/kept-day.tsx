import { type SessionId } from '@repo/domain'
import { Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { MenuItem } from '@/components/ui/menu'
import { daySubject, useSubjectOpen, useViewer } from '@/lib/data'
import { heldDays, onHeldDays } from '@/lib/offline/held-days'
import { askStatus, onStatus } from '@/lib/offline/link'
import { type Status } from '@/lib/offline/messages'
import { Queue } from './queue-lazy'

/*
 * A day says where it is kept (docs/design/offline-day.md, section 9): before
 * leaving home the person sees that the court's bad signal will not matter.
 * "Kept" is the whole of it, the screens' code, the faces and the rows; until
 * then it says it is on its way. Nothing is said where nothing is kept: a day
 * that is over, or a browser or a build with no offline worker. Plain register.
 */

type KeptDay = 'kept' | 'saving'

function useKeptDay(sessionId: SessionId): KeptDay | undefined {
  const account = useViewer().accountId
  const rows = useSubjectOpen(daySubject(sessionId))
  const [held, setHeld] = useState(false)
  const [status, setStatus] = useState<Status | undefined>(undefined)
  useEffect(() => {
    function read(): void {
      setHeld(heldDays(account).some((day) => day.sessionId === sessionId))
    }
    read()
    const stopDays = onHeldDays(read)
    /* Another tab of the account may be the one that holds or lets go. */
    window.addEventListener('storage', read)
    const stopStatus = onStatus(setStatus)
    void askStatus().then((answer) => {
      if (answer !== undefined) setStatus(answer)
    })
    return () => {
      stopDays()
      window.removeEventListener('storage', read)
      stopStatus()
    }
  }, [account, sessionId])
  if (!held || status === undefined) return undefined
  return rows && status.dayKept && status.facesKept >= status.facesWanted ? 'kept' : 'saving'
}

/** In a day's header: where the day is kept, and the way to what the device keeps. */
export function KeptDayButton({
  sessionId,
  className,
}: {
  sessionId: SessionId
  className?: string
}) {
  const intl = useIntl()
  const kept = useKeptDay(sessionId)
  const [open, setOpen] = useState(false)
  if (kept === undefined) return null
  return (
    <>
      <IconButton
        label={intl.formatMessage({ id: 'queueBar.day' }, { kept })}
        data-testid="session-kept"
        data-kept={kept}
        {...(className === undefined ? {} : { className })}
        {...Queue.intent}
        onClick={() => {
          setOpen(true)
        }}
      >
        <Smartphone aria-hidden="true" className={kept === 'saving' ? 'opacity-50' : undefined} />
      </IconButton>
      <Queue.Sheet open={open} onOpenChange={setOpen} />
    </>
  )
}

/** The same in a header's "..." menu, for when the header has no room; the menu's owner opens the sheet. */
export function KeptDayItem({ sessionId, onOpen }: { sessionId: SessionId; onOpen: () => void }) {
  const intl = useIntl()
  const kept = useKeptDay(sessionId)
  if (kept === undefined) return null
  return (
    <MenuItem testId="hub-tools-kept" icon={<Smartphone className="size-4" />} onSelect={onOpen}>
      {intl.formatMessage({ id: 'queueBar.day' }, { kept })}
    </MenuItem>
  )
}

/** On the person's own screen: what this device keeps, whatever screen it was kept from. */
export function DeviceButton() {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton
        label={intl.formatMessage({ id: 'queueBar.device' })}
        data-testid="you-device"
        {...Queue.intent}
        onClick={() => {
          setOpen(true)
        }}
      >
        <Smartphone aria-hidden="true" />
      </IconButton>
      <Queue.Sheet open={open} onOpenChange={setOpen} />
    </>
  )
}
