import { Suspense, use, useEffect, useState, useSyncExternalStore } from 'react'
import { AttendanceId, type Row, type SubjectKey } from '@repo/domain'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { Button } from '@/components/ui/button'
import { currentPlayerId } from '@/lib/data/persona'
import { prototypeEnabled } from '@/lib/data/prototype'
import { subjectCollections } from '@/lib/data/subjects/collections'
import { isLeading, onLeading } from '@/lib/data/subjects/leader'
import {
  enqueue,
  onOutbox,
  outboxRevision,
  recentSends,
  restore,
  startOutbox,
  waitingShown,
  type Sent,
} from '@/lib/data/subjects/outbox'
import { keep, type Waiting } from '@/lib/data/subjects/outbox-storage'
import { useSubject } from '@/lib/data/subjects/ready'
import { whenStoreOpen } from '@/lib/data/subjects/store'
import { NotSentActions } from '../../../app/-route/not-sent-actions'

/* Dev-only (D2 piece 5's proof): optimistic taps through the outbox, beside the old layer. */

const day: SubjectKey = 'day:session-next'
const sessionId = 'session-next'

type Snapshot = { revision: number; waiting: readonly Waiting[]; sends: readonly Sent[] }

let cached: Snapshot | undefined

function snapshot(): Snapshot {
  const revision = outboxRevision()
  if (cached?.revision === revision) return cached
  cached = { revision, waiting: waitingShown(), sends: recentSends() }
  return cached
}

function noLeader(): boolean {
  return false
}

function attendancesCollection() {
  const collection = subjectCollections().attendances
  if (collection === undefined) throw new Error('No attendances collection')
  return collection
}

/** A tap: the row as it will be, kept and sent by the leader. */
function markPresence(row: Row<'attendances'>, present: boolean, refused = false) {
  /* A refused tap shows on a real row but names an attendance the API does not have. */
  const attendanceId = refused ? AttendanceId.parse(`missing-${String(Date.now())}`) : row.id
  return enqueue('markPresence', { attendanceId, present }, [
    { resource: 'attendances', put: { ...row, present } },
  ])
}

const dayMs = 24 * 60 * 60 * 1000

/**
 * A tap as a device that stayed offline for a month left it: kept 31 days
 * ago and never sent. Shown again, it goes to the list of those not sent.
 */
async function keepMonthOld(row: Row<'attendances'>): Promise<void> {
  const present = row.present !== true
  await keep({
    commandId: crypto.randomUUID(),
    account: currentPlayerId(),
    name: 'markPresence',
    input: { attendanceId: row.id, present },
    rows: [{ resource: 'attendances', put: { ...row, present } }],
    madeAt: Date.now() - 31 * dayMs,
  })
  await restore()
}

/** The collections open with the device (piece 6): the proof waits for them. */
export function OutboxProof() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-text-muted">Opening the device...</p>}>
      <Opened />
    </Suspense>
  )
}

function Opened() {
  use(whenStoreOpen())
  useEffect(() => {
    startOutbox()
  }, [])
  const leading = useSyncExternalStore(onLeading, isLeading, noLeader)
  const shown = useSyncExternalStore(onOutbox, snapshot, snapshot)
  const state = useSubject(day)
  const { data } = useLiveQuery((q) =>
    q
      .from({ attendance: attendancesCollection() })
      .where(({ attendance }) => eq(attendance.sessionId, sessionId)),
  )
  const rows = data
    .filter((row) => row.answer === 'in')
    .sort((a, b) => a.playerId.localeCompare(b.playerId))
  const [latency, setLatency] = useState(() =>
    prototypeEnabled ? (window.localStorage.getItem('mock:latency') ?? '0') : '',
  )

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-6 px-5 py-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-4xl leading-none uppercase">Outbox</h1>
        <p className="text-sm text-text-muted" data-testid="outbox-tab">
          {leading ? 'This tab leads and sends.' : 'Another tab leads; this one stores and shows.'}{' '}
          {day}: {state.kind === 'ready' ? `ready at ${String(state.version)}` : state.kind}
        </p>
      </header>

      <section className="flex flex-wrap items-end gap-2">
        <Button
          data-testid="outbox-five"
          onClick={() => {
            for (const row of rows.slice(0, 5)) markPresence(row, row.present !== true)
          }}
        >
          Five taps
        </Button>
        <Button
          variant="secondary"
          data-testid="outbox-refused"
          onClick={() => {
            const row = rows[0]
            if (row !== undefined) markPresence(row, row.present !== true, true)
          }}
        >
          A tap the API refuses (first row)
        </Button>
        <Button
          variant="secondary"
          data-testid="outbox-month-old"
          onClick={() => {
            const row = rows[1]
            if (row !== undefined) void keepMonthOld(row)
          }}
        >
          A tap kept 31 days ago (second row)
        </Button>
        {prototypeEnabled ? (
          <label className="flex flex-col gap-1 text-sm">
            Mock latency (ms)
            <input
              className="min-h-11 w-28 rounded border border-border bg-surface px-3"
              value={latency}
              onChange={(event) => {
                setLatency(event.target.value)
                window.localStorage.setItem('mock:latency', event.target.value)
              }}
              data-testid="outbox-latency"
            />
          </label>
        ) : null}
      </section>

      <NotSentActions />

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          Presence on {sessionId} (subject collection)
        </h2>
        <ul className="grid grid-cols-1 gap-2 @3xl/screen:grid-cols-2" data-testid="outbox-rows">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex items-center gap-2 rounded border border-border p-3 text-sm"
              data-testid="outbox-row"
            >
              <span className="font-semibold">{row.playerId}</span>
              <span className="text-text-muted">
                {row.present === null ? 'not marked' : row.present ? 'present' : 'absent'}
              </span>
              <span className="grow" />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  markPresence(row, row.present !== true)
                }}
              >
                Toggle
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          Waiting ({String(shown.waiting.length)})
        </h2>
        <ul className="flex flex-col gap-1 text-sm tabular-nums" data-testid="outbox-waiting">
          {shown.waiting.map((waiting) => (
            <li key={waiting.commandId}>
              {waiting.name} {waiting.commandId.slice(0, 8)} made{' '}
              {new Date(waiting.madeAt).toLocaleTimeString()}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          Requests sent by this tab
        </h2>
        <ul className="flex flex-col gap-1 text-sm tabular-nums" data-testid="outbox-sends">
          {shown.sends.map((sent) => (
            <li key={sent.at}>
              {new Date(sent.at).toLocaleTimeString()}: {String(sent.commands)} commands,{' '}
              {String(sent.applied)} applied, {String(sent.refused)} refused, {String(sent.ms)} ms
              {sent.failed === undefined ? '' : `, failed: ${sent.failed}`}
              {sent.reasons === undefined || sent.reasons.length === 0
                ? ''
                : ` (${sent.reasons.join('; ')})`}
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
