import { useId, useState, useSyncExternalStore } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import {
  discardNotSent,
  notSentShown,
  onOutbox,
  optimisticCommands,
  outboxRevision,
  sendAgain,
} from '@/lib/data/subjects/outbox'
import { type Waiting } from '@/lib/data/subjects/outbox-storage'

/*
 * The actions this device kept for more than thirty days without sending
 * them (`tooOldToSend`): which they were and when, and per action the choice
 * to send it again or let it go. Beside them, the actions the server refused
 * when the connection came back and that the device keeps to be read (a game
 * started offline that could not start, what was logged in it, its end):
 * those can only be let go, since sent again they would be refused again.
 * Nothing shows while there are none. Plain register: it is about trust in
 * what was recorded.
 */

type Snapshot = { revision: number; actions: readonly Waiting[] }

let cached: Snapshot | undefined

function snapshot(): Snapshot {
  const revision = outboxRevision()
  if (cached?.revision === revision) return cached
  cached = { revision, actions: notSentShown() }
  return cached
}

function isKnown(name: string): name is (typeof optimisticCommands)[number] {
  return optimisticCommands.some((known) => known === name)
}

export function NotSentActions() {
  const { actions } = useSyncExternalStore(onOutbox, snapshot, snapshot)
  const refused = actions.filter((action) => action.refused !== undefined)
  const old = actions.filter((action) => action.refused === undefined)
  return (
    <>
      {refused.length === 0 ? null : <Actions actions={refused} refused />}
      {old.length === 0 ? null : <Actions actions={old} refused={false} />}
    </>
  )
}

function Actions({ actions, refused }: { actions: readonly Waiting[]; refused: boolean }) {
  const titleId = useId()
  return (
    <section
      className="@container flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
      aria-labelledby={titleId}
      data-testid={refused ? 'not-accepted' : 'not-sent'}
    >
      <h2 id={titleId} className="text-base font-semibold">
        <FormattedMessage id={refused ? 'notSent.refused.title' : 'notSent.title'} />
      </h2>
      <p className="text-sm text-text-muted">
        <FormattedMessage
          id={refused ? 'notSent.refused.about' : 'notSent.about'}
          values={{ count: actions.length }}
        />
      </p>
      <ul className="flex flex-col divide-y divide-border">
        {actions.map((action) => (
          <NotSentAction key={action.commandId} action={action} />
        ))}
      </ul>
    </section>
  )
}

function NotSentAction({ action }: { action: Waiting }) {
  const again = action.refused === undefined
  const intl = useIntl()
  const [busy, setBusy] = useState(false)
  const label = isKnown(action.name)
    ? intl.formatMessage({ id: `notSent.command.${action.name}` })
    : intl.formatMessage({ id: 'notSent.command.other' })

  function run(work: () => Promise<unknown>): void {
    setBusy(true)
    void work().finally(() => {
      setBusy(false)
    })
  }

  return (
    <li
      className="flex flex-col gap-2 py-3 @md:flex-row @md:items-center @md:gap-4"
      data-testid="not-sent-action"
    >
      <div className="flex grow flex-col">
        <span className="text-sm font-semibold">{label}</span>
        <span className="text-sm text-text-muted tabular-nums">
          <FormattedMessage id="notSent.madeAt" values={{ at: action.madeAt }} />
        </span>
      </div>
      <div className={again ? 'grid grid-cols-2 gap-2 @md:flex' : 'flex'}>
        {again ? (
          <Button
            variant="secondary"
            disabled={busy}
            aria-label={intl.formatMessage({ id: 'notSent.sendAgainNamed' }, { action: label })}
            onClick={() => {
              run(() => sendAgain(action.commandId))
            }}
            data-testid="not-sent-again"
          >
            <FormattedMessage id="notSent.sendAgain" />
          </Button>
        ) : null}
        <Button
          variant="ghost"
          disabled={busy}
          aria-label={intl.formatMessage({ id: 'notSent.discardNamed' }, { action: label })}
          onClick={() => {
            run(() => discardNotSent(action.commandId))
          }}
          data-testid="not-sent-discard"
        >
          <FormattedMessage id="notSent.discard" />
        </Button>
      </div>
    </li>
  )
}
