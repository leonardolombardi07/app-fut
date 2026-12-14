import { SessionId } from '@repo/domain'
import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import {
  onOutbox,
  optimisticCommands,
  outboxRevision,
  waitingShown,
} from '@/lib/data/subjects/outbox'
import { type Waiting } from '@/lib/data/subjects/outbox-storage'
import { daySubject, useViewer } from '@/lib/data'
import { onStore, stateOf } from '@/lib/data/subjects/store'
import { needsInstall } from '@/lib/offline/install'
import { heldDays, onHeldDays } from '@/lib/offline/held-days'
import { askStatus, onStatus } from '@/lib/offline/link'
import { type Status } from '@/lib/offline/messages'
import { space } from '@/lib/punctuation'
import { NotSentActions } from '../../-route/not-sent-actions'

/*
 * Behind the shell's line of actions not yet sent: what waits, in the order
 * it was made; what was never sent; and what this device keeps to work with
 * no connection. Plain register.
 */

type Snapshot = { revision: number; waiting: readonly Waiting[] }

let cached: Snapshot | undefined

function snapshot(): Snapshot {
  const revision = outboxRevision()
  if (cached?.revision === revision) return cached
  cached = {
    revision,
    waiting: waitingShown().filter((action) => action.notSentAt === undefined),
  }
  return cached
}

function isKnown(name: string): name is (typeof optimisticCommands)[number] {
  return optimisticCommands.some((known) => known === name)
}

function isOnline(): boolean {
  return navigator.onLine
}

function watchOnline(listener: () => void): () => void {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

export function QueueSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const { waiting } = useSyncExternalStore(onOutbox, snapshot, snapshot)
  const online = useSyncExternalStore(watchOnline, isOnline, () => true)
  const waitingId = useId()
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'queue.title' })}
      help={intl.formatMessage({ id: 'queue.help' })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="queue-sheet"
    >
      <div className="@container flex flex-col gap-6">
        <section className="flex flex-col gap-3" aria-labelledby={waitingId}>
          <h3 id={waitingId} className="text-base font-semibold">
            <FormattedMessage id="queue.waiting.title" />
          </h3>
          <p className="text-sm text-text-muted" data-testid="queue-about">
            {waiting.length === 0 ? (
              <FormattedMessage id="queue.waiting.empty" />
            ) : (
              <FormattedMessage id="queue.waiting.about" values={{ count: waiting.length }} />
            )}
            {online ? null : (
              <>
                {space}
                <FormattedMessage id="queue.offline" />
              </>
            )}
          </p>
          {waiting.length === 0 ? null : (
            <ol className="flex flex-col divide-y divide-border" data-testid="queue-waiting">
              {waiting.map((action) => (
                <li key={action.commandId} className="flex flex-col py-3">
                  <span className="text-sm font-semibold">
                    {isKnown(action.name)
                      ? intl.formatMessage({ id: `notSent.command.${action.name}` })
                      : intl.formatMessage({ id: 'notSent.command.other' })}
                  </span>
                  <span className="text-sm text-text-muted tabular-nums">
                    <FormattedMessage id="queue.madeAt" values={{ at: action.madeAt }} />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
        <NotSentActions />
        <Kept />
      </div>
    </Sheet>
  )
}

/** Whether every held day's rows are on the device as this reader's to open. */
function rowsKept(account: string): boolean {
  return heldDays(account).every((day) => {
    const id = SessionId.safeParse(day.sessionId)
    return id.success && stateOf(daySubject(id.data)).kind === 'ready'
  })
}

/** What this device keeps for the account: its held days, and whether all of them is here yet. */
function Kept() {
  const account = useViewer().accountId
  const [days, setDays] = useState(() => heldDays(account).length)
  const rows = useSyncExternalStore(
    onStore,
    () => rowsKept(account),
    () => true,
  )
  /* Read once the sheet is open: an iPhone outside the home screen loses what it keeps in a week. */
  const [install] = useState(needsInstall)
  const [status, setStatus] = useState<Status | undefined>(undefined)
  /* False once the browser said it may clear this site's storage under pressure. */
  const [safe, setSafe] = useState(true)
  const titleId = useId()
  useEffect(() => {
    function read(): void {
      setDays(heldDays(account).length)
    }
    read()
    const stopDays = onHeldDays(read)
    window.addEventListener('storage', read)
    const stopStatus = onStatus(setStatus)
    void askStatus().then((answer) => {
      if (answer !== undefined) setStatus(answer)
    })
    if ('storage' in navigator && typeof navigator.storage.persisted === 'function') {
      navigator.storage.persisted().then(setSafe, () => undefined)
    }
    return () => {
      stopDays()
      window.removeEventListener('storage', read)
      stopStatus()
    }
  }, [account])
  /* No worker (a browser without them, a build that registers none): the rows are kept, the app is not. */
  const saving =
    days > 0 &&
    status !== undefined &&
    (!rows || !status.dayKept || status.facesKept < status.facesWanted)
  return (
    <section className="flex flex-col gap-2" aria-labelledby={titleId} data-testid="queue-kept">
      <h3 id={titleId} className="text-base font-semibold">
        <FormattedMessage id="queue.kept.title" />
      </h3>
      <p className="text-sm text-text-muted">
        {days === 0 ? (
          <FormattedMessage id="queue.kept.none" />
        ) : saving ? (
          <FormattedMessage id="queue.kept.saving" />
        ) : (
          <FormattedMessage id="queue.kept.days" values={{ days }} />
        )}
        {days > 0 && install ? (
          <>
            {space}
            <span data-testid="queue-install">
              <FormattedMessage id="queue.kept.install" />
            </span>
          </>
        ) : null}
        {days > 0 && !safe && !install ? (
          <>
            {space}
            <FormattedMessage id="queue.kept.mayBeCleared" />
          </>
        ) : null}
      </p>
    </section>
  )
}
