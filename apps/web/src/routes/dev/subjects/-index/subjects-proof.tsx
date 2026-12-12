import { Suspense, useState, useSyncExternalStore } from 'react'
import { type SubjectKey } from '@repo/domain'
import { Button } from '@/components/ui/button'
import { subjectCollections, subjectResources } from '@/lib/data/subjects/collections'
import { isLeading, onLeading } from '@/lib/data/subjects/leader'
import { useSubject, useSubjectsReady } from '@/lib/data/subjects/ready'
import {
  askAgain,
  heldEpoch,
  heldSubjects,
  holdsOf,
  onStore,
  pretend,
  recentAsks,
  release,
  rowsHeldBy,
  storeRevision,
  type Asked,
} from '@/lib/data/subjects/store'
import { SocketPanel } from './socket-panel'

/* Dev-only (D2 piece 4's proof): the subject store beside the old layer. */

const firstOpen: SubjectKey[] = ['core:group-quinta', 'day:session-next']

/**
 * What the screen shows, rebuilt only when the store changes: the store lives
 * outside React, and the compiler would keep a render that read it directly.
 */
type Snapshot = {
  revision: number
  epoch: string | undefined
  held: { key: SubjectKey; holds: number; rows: number }[]
  counts: { name: string; size: number }[]
  asks: readonly Asked[]
}

let cached: Snapshot | undefined

function snapshot(): Snapshot {
  const revision = storeRevision()
  if (cached?.revision === revision) return cached
  const collections = subjectCollections()
  cached = {
    revision,
    epoch: heldEpoch(),
    held: heldSubjects().map((key) => ({ key, holds: holdsOf(key), rows: rowsHeldBy(key) })),
    counts: subjectResources.map((name) => ({ name, size: collections[name]?.size ?? 0 })),
    asks: recentAsks(),
  }
  return cached
}

function noLeader(): boolean {
  return false
}

export function SubjectsProof() {
  const [open, setOpen] = useState<SubjectKey[]>(firstOpen)
  const [draft, setDraft] = useState('day:session-past-1')
  const [waiting, setWaiting] = useState<SubjectKey | undefined>(undefined)
  const leading = useSyncExternalStore(onLeading, isLeading, noLeader)
  const shown = useSyncExternalStore(onStore, snapshot, snapshot)

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-6 px-5 py-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-4xl leading-none uppercase">Subjects</h1>
        <p className="text-sm text-text-muted" data-testid="subjects-tab">
          {leading ? 'This tab leads (holds the lock).' : 'Another tab leads.'} Epoch:{' '}
          {shown.epoch ?? 'none'}
        </p>
      </header>

      <SocketPanel />

      <section className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          Subject
          <input
            className="min-h-11 rounded border border-border bg-surface px-3"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value)
            }}
            data-testid="subjects-draft"
          />
        </label>
        <Button
          data-testid="subjects-open"
          onClick={() => {
            if (!open.includes(draft)) setOpen([...open, draft])
          }}
        >
          Open
        </Button>
        <Button
          variant="secondary"
          data-testid="subjects-suspend"
          onClick={() => {
            setWaiting(waiting === undefined ? draft : undefined)
          }}
        >
          {waiting === undefined ? 'Suspend on it' : 'Stop waiting'}
        </Button>
        <Button
          variant="secondary"
          data-testid="subjects-epoch"
          onClick={() => {
            pretend({ epoch: 'another-timeline' })
          }}
        >
          Pretend another epoch
        </Button>
      </section>

      {waiting === undefined ? null : (
        <Suspense fallback={<p className="text-sm">Waiting for {waiting}...</p>}>
          <Waiting subject={waiting} />
        </Suspense>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">Open here</h2>
        <ul className="flex flex-col gap-2">
          {open.map((key) => (
            <OpenSubject
              key={key}
              subject={key}
              onClose={() => {
                setOpen(open.filter((other) => other !== key))
              }}
            />
          ))}
        </ul>
      </section>

      <HeldSubjects held={shown.held} />
      <Counts counts={shown.counts} />
      <Asks asks={shown.asks} />
    </main>
  )
}

function Waiting({ subject }: { subject: SubjectKey }) {
  useSubjectsReady(subject)
  return (
    <p className="text-sm" data-testid="subjects-arrived">
      {subject} arrived.
    </p>
  )
}

function OpenSubject({ subject, onClose }: { subject: SubjectKey; onClose: () => void }) {
  const state = useSubject(subject)
  return (
    <li
      className="flex flex-wrap items-center gap-2 rounded border border-border p-3"
      data-testid="subjects-row"
    >
      <span className="font-semibold">{subject}</span>
      <span className="text-sm text-text-muted">
        {state.kind === 'ready'
          ? `ready at ${String(state.version)}, access ${state.access}`
          : state.kind}
      </span>
      <span className="grow" />
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          askAgain(subject)
        }}
      >
        Since
      </Button>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          askAgain(subject, true)
        }}
      >
        Whole
      </Button>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          pretend({ access: { key: subject, access: 'another-access' } })
          askAgain(subject)
        }}
      >
        Other access
      </Button>
      <Button size="sm" variant="ghost" onClick={onClose}>
        Close (let go in 30 s)
      </Button>
    </li>
  )
}

function HeldSubjects({ held }: { held: Snapshot['held'] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
        Held by the store
      </h2>
      <table className="text-sm">
        <thead>
          <tr className="text-left text-text-muted">
            <th>Subject</th>
            <th>Holds</th>
            <th>Rows</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {held.map(({ key, holds, rows }) => (
            <tr key={key} data-testid="subjects-held">
              <td>{key}</td>
              <td>{holds}</td>
              <td>{rows}</td>
              <td>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    release(key)
                  }}
                >
                  Let go now
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Counts({ counts }: { counts: Snapshot['counts'] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
        Rows in the subject collections
      </h2>
      <ul className="grid grid-cols-2 gap-x-6 text-sm @lg:grid-cols-4" data-testid="subjects-counts">
        {counts.map(({ name, size }) => (
          <li key={name} className="flex justify-between">
            <span>{name}</span>
            <span>{size}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Asks({ asks }: { asks: Snapshot['asks'] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">Requests</h2>
      <ol className="flex flex-col gap-1 text-xs" data-testid="subjects-asks">
        {asks.map((ask) => (
          <li key={`${String(ask.at)}-${ask.asked.map((one) => one.key).join(',')}`}>
            {new Date(ask.at).toLocaleTimeString()} asked{' '}
            {ask.asked
              .map((one) => (one.since === undefined ? one.key : `${one.key}@${String(one.since)}`))
              .join(', ')}{' '}
            {ask.failed === undefined
              ? `answered ${ask.answered.join(', ')}; ${String(ask.rows)} rows, ${String(ask.dropped)} dropped, ${String(ask.ms)} ms`
              : `failed: ${ask.failed}`}
          </li>
        ))}
      </ol>
    </section>
  )
}
