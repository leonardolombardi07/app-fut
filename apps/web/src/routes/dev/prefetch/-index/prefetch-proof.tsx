import { useEffect, useState, useSyncExternalStore } from 'react'
import { subjectKey, type SubjectKey } from '@repo/domain'
import { Button } from '@/components/ui/button'
import { useNamedQueryKept } from '@/lib/data/named-queries'
import { subjectCollections } from '@/lib/data/subjects/collections'
import { peekTally } from '@/lib/data/subjects/counters'
import { intentProps, readAheadAround } from '@/lib/data/subjects/prefetch'
import { useSubject } from '@/lib/data/subjects/ready'
import { onStore, prefetchedSubjects, stateOf, storeRevision } from '@/lib/data/subjects/store'

/*
 * Dev-only (D2 piece 8's proof). Holds a group's core and reads ahead what
 * its home most likely leads to once the page is idle; a day's button reads
 * its subject on intent (pointer, touch, focus) and opens it on a click,
 * timing the click to ready. Below, what the page would report as it goes,
 * and a championship's public page read by its named query.
 */

const group = 'group-quinta'
const core = subjectKey('core', group)

type Day = { key: SubjectKey; label: string }

type Snapshot = {
  revision: number
  days: Day[]
  ahead: { key: SubjectKey; state: string }[]
}

let cached: Snapshot | undefined

function describe(key: SubjectKey): string {
  const state = stateOf(key)
  return state.kind === 'ready' ? `ready at ${String(state.version)}` : state.kind
}

function snapshot(): Snapshot {
  const revision = storeRevision()
  if (cached?.revision === revision) return cached
  const sessions = (subjectCollections().sessions?.toArray ?? [])
    .filter((row) => row.groupId === group)
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
    .slice(0, 8)
  cached = {
    revision,
    days: sessions.map((row) => ({
      key: subjectKey('day', row.id),
      label: `${row.startsAt.slice(0, 10)} ${row.status}`,
    })),
    ahead: prefetchedSubjects().map((key) => ({ key, state: describe(key) })),
  }
  return cached
}

function OpenedDay({ day, clickedAt }: { day: SubjectKey; clickedAt: number }) {
  const state = useSubject(day)
  const [took, setTook] = useState<number | undefined>(undefined)
  useEffect(() => {
    if (state.kind === 'ready' && took === undefined) {
      setTook(Math.round(performance.now() - clickedAt))
    }
  }, [state.kind, took, clickedAt])
  return (
    <p className="text-sm tabular-nums" data-testid="prefetch-opened">
      {day}: {state.kind}
      {took === undefined ? '' : `, ready ${String(took)} ms after the click`}
    </p>
  )
}

function PublicPage({ address }: { address: string }) {
  const page = useNamedQueryKept('championshipPage', { address })
  if (page === undefined) {
    return (
      <p className="text-sm" data-testid="public-page">
        No answer (unknown or unpublished).
      </p>
    )
  }
  const counts = Object.entries(page.rows).map(([name, rows]) => `${name} ${String(rows.length)}`)
  const [competition] = page.rows.competitions
  return (
    <p className="text-sm tabular-nums" data-testid="public-page">
      {competition?.name ?? page.competitionId}: {counts.join(', ')}
    </p>
  )
}

export function PrefetchProof() {
  const coreState = useSubject(core)
  const shown = useSyncExternalStore(onStore, snapshot, snapshot)
  const [opened, setOpened] = useState<{ day: SubjectKey; at: number } | undefined>(undefined)
  const [tally, setTally] = useState(peekTally)
  const [draft, setDraft] = useState('')
  const [address, setAddress] = useState<string | undefined>(undefined)

  useEffect(() => readAheadAround(group), [])
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTally(peekTally())
    }, 1000)
    return () => {
      window.clearInterval(timer)
    }
  }, [])

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-6 px-5 py-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-4xl leading-none uppercase">Reading ahead</h1>
        <p className="text-sm text-text-muted">
          {core}: {coreState.kind}
        </p>
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          Read ahead, held by nothing
        </h2>
        <ul className="flex flex-col gap-1 text-sm tabular-nums" data-testid="prefetch-ahead">
          {shown.ahead.map((one) => (
            <li key={one.key}>
              {one.key}: {one.state}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">Days</h2>
        <div className="flex flex-wrap gap-2">
          {shown.days.map((day) => (
            <Button
              key={day.key}
              variant="secondary"
              data-testid="prefetch-day"
              {...intentProps(day.key)}
              onClick={() => {
                setOpened({ day: day.key, at: performance.now() })
              }}
            >
              {day.label}
            </Button>
          ))}
        </div>
        {opened === undefined ? null : (
          <OpenedDay key={opened.day} day={opened.day} clickedAt={opened.at} />
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          Counted on this page
        </h2>
        <pre className="text-sm whitespace-pre-wrap tabular-nums" data-testid="prefetch-tally">
          {JSON.stringify(tally)}
        </pre>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          Public page
        </h2>
        <div className="flex flex-wrap items-end gap-2">
          <input
            className="min-h-11 w-64 rounded border border-border bg-surface px-3 text-sm"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value)
            }}
            aria-label="Championship address"
            data-testid="public-draft"
          />
          <Button
            variant="secondary"
            onClick={() => {
              setAddress(draft.trim() === '' ? undefined : draft.trim())
            }}
          >
            Read its page
          </Button>
        </div>
        {address === undefined ? null : <PublicPage address={address} />}
      </section>
    </main>
  )
}
