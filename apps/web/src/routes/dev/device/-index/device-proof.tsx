import { useEffect, useState, useSyncExternalStore } from 'react'
import { SubjectKey } from '@repo/domain'
import { Button } from '@/components/ui/button'
import { currentPlayerId } from '@/lib/data/persona'
import { openedDevice, subjectCollections, subjectResources } from '@/lib/data/subjects/collections'
import { forgetAccount } from '@/lib/data/subjects/outbox'
import { waitingFor } from '@/lib/data/subjects/outbox-storage'
import { useSubject } from '@/lib/data/subjects/ready'
import {
  forgetDevice,
  heldSubjects,
  holdsOf,
  onStore,
  recentAsks,
  restoreTook,
  stateOf,
  storeMode,
  storeRevision,
  type StoreMode,
} from '@/lib/data/subjects/store'

/*
 * Dev-only (D2 piece 6's proof): what the device keeps per account. Opens
 * two subjects; after a reload they should be ready before the first request,
 * which then asks "since" and carries nothing new. "Sign out here" removes
 * what this account keeps, as signing out will.
 */

const opened: SubjectKey[] = ['core:group-quinta', 'day:session-next']

/* When this page load started, and when each subject first became ready. */
const loadedAt = Date.now() - Math.round(performance.now())
const readyAt = new Map<SubjectKey, number>()

type Snapshot = {
  revision: number
  mode: StoreMode
  device: string
  restoreMs: number | undefined
  held: { key: SubjectKey; state: string; holds: number }[]
  counts: { name: string; size: number }[]
  firstAsk: { at: number; asked: string; answered: string; rows: number } | undefined
  /** When every opened subject was first ready, in ms after load. */
  allReadyAt: number | undefined
}

let cached: Snapshot | undefined

function describeState(key: SubjectKey): string {
  const state = stateOf(key)
  if (state.kind === 'ready') return `ready at ${String(state.version)} (${state.access})`
  return state.kind
}

function snapshot(): Snapshot {
  const revision = storeRevision()
  if (cached?.revision === revision) return cached
  for (const key of opened) {
    if (!readyAt.has(key) && stateOf(key).kind === 'ready') readyAt.set(key, Date.now())
  }
  const readyTimes = opened.map((key) => readyAt.get(key))
  const device = openedDevice()
  const collections = subjectCollections()
  const asks = recentAsks()
  const first = asks[asks.length - 1]
  cached = {
    revision,
    mode: storeMode(),
    device:
      device === undefined
        ? 'not open'
        : device.device.kind === 'kept'
          ? `kept in OPFS for ${device.device.account} (read back in ${String(device.restoredInMs)} ms)`
          : `memory (${device.device.why})`,
    restoreMs: restoreTook(),
    allReadyAt: readyTimes.every((at) => at !== undefined)
      ? Math.max(...readyTimes) - loadedAt
      : undefined,
    held: heldSubjects().map((key) => ({ key, state: describeState(key), holds: holdsOf(key) })),
    counts: subjectResources
      .map((name) => ({ name, size: collections[name]?.size ?? 0 }))
      .filter((count) => count.size > 0),
    firstAsk:
      first === undefined
        ? undefined
        : {
            at: first.at,
            asked: first.asked
              .map((asked) => `${asked.key}${asked.since === undefined ? ' whole' : ` since ${String(asked.since)}`}`)
              .join(', '),
            answered: first.answered.join(', '),
            rows: first.rows,
          },
  }
  return cached
}

type Kept = { files: string[]; waiting: number; databases: string[] }

async function listKept(): Promise<Kept> {
  const files: string[] = []
  const root = await navigator.storage.getDirectory()
  for await (const name of root.keys()) files.push(name)
  const databases = (await indexedDB.databases()).map((database) => database.name ?? '?')
  const waiting = (await waitingFor(currentPlayerId())).length
  return { files: files.sort(), waiting, databases: databases.sort() }
}

function SubjectLine({ subject }: { subject: SubjectKey }) {
  const state = useSubject(subject)
  return (
    <li>
      {subject}: {state.kind === 'ready' ? `ready at ${String(state.version)}` : state.kind}
    </li>
  )
}

export function DeviceProof() {
  const shown = useSyncExternalStore(onStore, snapshot, snapshot)
  const [kept, setKept] = useState<Kept | undefined>(undefined)
  const [extra, setExtra] = useState<SubjectKey[]>([])
  const [draft, setDraft] = useState('day:session-past-1')
  useEffect(() => {
    void listKept().then(setKept)
  }, [shown.mode])

  const { allReadyAt } = shown
  const beforeAsk =
    allReadyAt !== undefined &&
    (shown.firstAsk === undefined || allReadyAt <= shown.firstAsk.at - loadedAt)

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-6 px-5 py-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-4xl leading-none uppercase">Device storage</h1>
        <p className="text-sm text-text-muted" data-testid="device-mode">
          Mode: {shown.mode}. Device: {shown.device}. Opened in{' '}
          {shown.restoreMs === undefined ? '...' : `${String(shown.restoreMs)} ms`}.
        </p>
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">Opened</h2>
        <ul className="flex flex-col gap-1 text-sm tabular-nums">
          {[...opened, ...extra].map((subject) => (
            <SubjectLine key={subject} subject={subject} />
          ))}
        </ul>
        <div className="flex flex-wrap items-end gap-2">
          <input
            className="min-h-11 w-64 rounded border border-border bg-surface px-3 text-sm"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value)
            }}
            aria-label="Subject to open"
            data-testid="device-draft"
          />
          <Button
            variant="secondary"
            data-testid="device-open"
            onClick={() => {
              const key = SubjectKey.safeParse(draft)
              if (key.success && !extra.includes(key.data)) setExtra([...extra, key.data])
            }}
          >
            Open here
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setExtra([])
            }}
          >
            Close the others
          </Button>
        </div>
        <p className="text-sm tabular-nums" data-testid="device-timeline">
          All ready{' '}
          {allReadyAt === undefined ? 'not yet' : `${String(allReadyAt)} ms after load`}; first
          request{' '}
          {shown.firstAsk === undefined
            ? 'none yet'
            : `${String(shown.firstAsk.at - loadedAt)} ms after load (${shown.firstAsk.asked}: ${shown.firstAsk.answered}, ${String(shown.firstAsk.rows)} rows)`}
          . {beforeAsk ? 'Ready before any request.' : ''}
        </p>
      </section>

      <section className="flex flex-wrap gap-2">
        <Button
          onClick={() => {
            window.location.reload()
          }}
        >
          Reload
        </Button>
        <Button
          variant="secondary"
          data-testid="device-sign-out"
          onClick={() => {
            void (async () => {
              await forgetDevice()
              await forgetAccount(currentPlayerId())
              setKept(await listKept())
            })()
          }}
        >
          Sign out here (forget this account)
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            void listKept().then(setKept)
          }}
        >
          List what is kept
        </Button>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">Kept</h2>
        <p className="text-sm tabular-nums" data-testid="device-kept">
          {kept === undefined
            ? '...'
            : `OPFS: ${kept.files.length === 0 ? 'nothing' : kept.files.join(', ')}. IndexedDB: ${kept.databases.join(', ') || 'nothing'}; ${String(kept.waiting)} commands waiting for this account.`}
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">Held</h2>
        <ul className="flex flex-col gap-1 text-sm tabular-nums" data-testid="device-held">
          {shown.held.map((held) => (
            <li key={held.key}>
              {held.key}: {held.state}, {String(held.holds)} holds
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">Rows</h2>
        <ul className="grid grid-cols-2 gap-1 text-sm tabular-nums @3xl/screen:grid-cols-4">
          {shown.counts.map((count) => (
            <li key={count.name}>
              {count.name}: {String(count.size)}
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
