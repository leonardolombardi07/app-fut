import {
  SubjectKey,
  idsNamedBy,
  namedResources,
  type ResourceName,
  type SubjectAsked,
  type SubjectsAnswer,
  type SubjectsRequest,
  type Wrote,
} from '@repo/domain'
import { reportCaught } from '@/lib/telemetry'
import { api, ensureBackend } from '../backend'
import { onHeard } from '../live'
import { prototypeEnabled } from '../prototype'
import { startRealtime } from '../signals'
import { feedOf, subjectResources } from './collections'
import { SubjectIndex } from './held'
import { startLeading } from './leader'

/*
 * The subject store (docs/design/data-loading.md sections 4 and 17, D2 piece
 * 4): it asks for the subjects screens open, writes each answer's rows into
 * the subject collections in one go, keeps its own index of what is held, and
 * lets a subject go once nothing has held it for a while. One request is in
 * flight at a time and later asks wait for the next: two answers applied out
 * of order could put an older copy of a row two subjects share over a newer
 * one. Outside React; screens read it through `ready.ts`.
 */

export type SubjectState =
  | { kind: 'loading' }
  | { kind: 'ready'; version: number; access: string }
  /** Not there, or not this reader's (never told apart): its rows are gone. */
  | { kind: 'missing' }
  | { kind: 'failed'; error: unknown }

const loading: SubjectState = { kind: 'loading' }

/** The wire's cap on subjects per request (`SubjectsRequest`). */
const askAtMost = 20

/** How long a subject nothing holds stays, so going back to a screen asks only "since". */
const releaseAfterMs = 30_000

const index = new SubjectIndex()
const states = new Map<SubjectKey, SubjectState>()
const holds = new Map<SubjectKey, number>()
const releaseTimers = new Map<SubjectKey, ReturnType<typeof setTimeout>>()
/** The highest version heard of each subject, to ask again for one heard while its answer was on the way. */
const heardVersions = new Map<SubjectKey, number>()

const wanted = new Set<SubjectKey>()
/** In the request now in flight. */
const onTheWay = new Set<SubjectKey>()
/** Asked next without "since": the prototype's mock cannot say what another tab wrote. */
const askWhole = new Set<SubjectKey>()
/* The version held when each subject on its way was asked: tells a race from a store that is behind. */
const askedFrom = new Map<SubjectKey, number | undefined>()
let asking = false
/* Set while subjects are read whole after another epoch: the outbox waits for it. */
let rereading = false

/* ------------------------------ Who listens ------------------------------- */

const listeners = new Set<() => void>()

export function onStore(listener: () => void): () => void {
  listeners.add(listener)
  return function stop() {
    listeners.delete(listener)
  }
}

/** Bumped on every change, so a snapshot can be rebuilt only when needed. */
let revision = 0

function changed(): void {
  revision += 1
  for (const listener of listeners) listener()
}

export function storeRevision(): number {
  return revision
}

export function stateOf(key: SubjectKey): SubjectState {
  return states.get(key) ?? loading
}

/* ----------------------------- The proof's log ---------------------------- */

/** One request and what came of it, for `/dev/subjects`. */
export type Asked = {
  at: number
  asked: SubjectAsked[]
  answered: string[]
  rows: number
  dropped: number
  ms: number
  failed?: string
}

let asks: readonly Asked[] = []

export function recentAsks(): readonly Asked[] {
  return asks
}

function logAsk(entry: Asked): void {
  asks = [entry, ...asks].slice(0, 30)
}

/* ------------------------------- Starting --------------------------------- */

let started = false

function start(): void {
  if (started) return
  started = true
  startLeading()
  /* What tells `live.ts` that a subject moved: the poll, or another tab's mock. */
  startRealtime()
  onHeard((heard) => {
    if (heard.kind === 'everything') {
      for (const key of index.subjects()) {
        if (prototypeEnabled) askWhole.add(key)
        wanted.add(key)
      }
    } else {
      for (const moved of heard.moved) {
        const key = SubjectKey.safeParse(moved.subject)
        if (!key.success) continue
        heardVersions.set(key.data, Math.max(heardVersions.get(key.data) ?? 0, moved.version))
        const held = index.subject(key.data)
        if (held !== undefined && moved.version > held.version) wanted.add(key.data)
      }
    }
    void pump()
  })
}

/* -------------------------------- Holding --------------------------------- */

/**
 * A screen opens a subject: asked unless held or on its way. Safe to call
 * while rendering: it tells no listener at once. A failed one is asked again
 * only by `askAgain` (the page's way to try again), never by rendering it.
 */
export function open(key: SubjectKey): void {
  start()
  if (!states.has(key) && !wanted.has(key) && !onTheWay.has(key)) want(key)
  if ((holds.get(key) ?? 0) === 0) releaseLater(key)
}

/** A mounted screen holds a subject; the returned function lets it go. */
export function hold(key: SubjectKey): () => void {
  open(key)
  holds.set(key, (holds.get(key) ?? 0) + 1)
  const timer = releaseTimers.get(key)
  if (timer !== undefined) clearTimeout(timer)
  releaseTimers.delete(key)
  changed()
  return function letGo() {
    const count = (holds.get(key) ?? 1) - 1
    if (count > 0) holds.set(key, count)
    else {
      holds.delete(key)
      releaseLater(key)
    }
    changed()
  }
}

export function holdsOf(key: SubjectKey): number {
  return holds.get(key) ?? 0
}

function releaseLater(key: SubjectKey): void {
  const prior = releaseTimers.get(key)
  if (prior !== undefined) clearTimeout(prior)
  releaseTimers.set(
    key,
    setTimeout(() => {
      releaseTimers.delete(key)
      if ((holds.get(key) ?? 0) === 0) release(key)
    }, releaseAfterMs),
  )
}

/** Let a subject go now: its version, and every row no other subject holds. */
export function release(key: SubjectKey): void {
  const writes = new Writes()
  writes.letGoAll(key)
  index.forgetSubject(key)
  writes.flush()
  states.delete(key)
  wanted.delete(key)
  changed()
}

/** Ask a subject again: "since" what is held, or whole with `whole`. */
export function askAgain(key: SubjectKey, whole = false): void {
  if (whole) askWhole.add(key)
  want(key)
}

/** For the proof: pretend the device read a subject under another `access` or epoch. */
export function pretend(change: { access?: { key: SubjectKey; access: string }; epoch?: string }): void {
  if (change.access !== undefined) {
    const held = index.subject(change.access.key)
    if (held !== undefined) index.setSubject(change.access.key, { ...held, access: change.access.access })
  }
  if (change.epoch !== undefined) index.epoch = change.epoch
  changed()
}

export function heldSubjects(): SubjectKey[] {
  return [...new Set([...index.subjects(), ...states.keys(), ...holds.keys()])]
}

export function rowsHeldBy(key: SubjectKey): number {
  return index.countOf(key)
}

export function heldEpoch(): string | undefined {
  return index.epoch
}

/* -------------------------------- Asking ---------------------------------- */

function want(key: SubjectKey): void {
  wanted.add(key)
  void pump()
}

async function pump(): Promise<void> {
  if (asking) return
  asking = true
  try {
    /* Subjects opened in the same task (a screen and its parts) go in one request. */
    await new Promise((resolve) => setTimeout(resolve, 0))
    while (wanted.size > 0) {
      const keys = [...wanted].slice(0, askAtMost)
      for (const key of keys) {
        wanted.delete(key)
        onTheWay.add(key)
      }
      try {
        await ask(keys)
      } finally {
        onTheWay.clear()
      }
    }
  } finally {
    asking = false
    if (rereading && wanted.size === 0) {
      rereading = false
      changed()
    }
  }
}

function asked(key: SubjectKey): SubjectAsked {
  const held = index.subject(key)
  const whole = askWhole.delete(key)
  askedFrom.set(key, held?.version)
  if (held === undefined || whole) return { key }
  return { key, since: held.version, access: held.access }
}

async function ask(keys: SubjectKey[]): Promise<void> {
  const subjects = keys.map(asked)
  const request: SubjectsRequest =
    index.epoch === undefined ? { subjects } : { epoch: index.epoch, subjects }
  const began = performance.now()
  try {
    await ensureBackend()
    const answer = await api.subjects(request)
    const { rows, dropped } = apply(answer)
    logAsk({
      at: Date.now(),
      asked: subjects,
      answered: answer.subjects.map((subject) => `${subject.key} ${subject.kind}`),
      rows,
      dropped,
      ms: Math.round(performance.now() - began),
    })
  } catch (error) {
    for (const key of keys) {
      /* A subject already shown stays as it was; the next signal asks again. */
      if (states.get(key)?.kind !== 'ready') states.set(key, { kind: 'failed', error })
    }
    logAsk({
      at: Date.now(),
      asked: subjects,
      answered: [],
      rows: 0,
      dropped: 0,
      ms: Math.round(performance.now() - began),
      failed: error instanceof Error ? error.message : String(error),
    })
  }
  changed()
}

/* -------------------------------- Applying -------------------------------- */

const nameable = new Set<ResourceName>(namedResources)

function resourceNamed(name: string): ResourceName | undefined {
  return subjectResources.find((resource) => resource === name)
}

/**
 * The writes of one answer, gathered by key and written at the end, each
 * collection in one sync transaction and all of them in the same task: a row
 * two subjects of one answer carry is written once, and a screen never sees
 * one collection ahead of another.
 */
class Writes {
  /* Whether the collection had the key before this answer. */
  readonly #had = new Map<ResourceName, Map<string, boolean>>()
  /* Keys with a new row from this answer. */
  readonly #fresh = new Map<ResourceName, Set<string>>()
  rows = 0
  dropped = 0
  /** Rows of the resources a subject may only name, whichever part of the answer carried them. */
  readonly nameable: { resource: ResourceName; key: string; raw: unknown }[] = []

  #touch(resource: ResourceName, key: string): void {
    let had = this.#had.get(resource)
    if (had === undefined) {
      had = new Map()
      this.#had.set(resource, had)
    }
    if (!had.has(key)) had.set(key, index.isHeld(resource, key))
  }

  /** Check a row from the wire and keep it; a row that fails is dropped, its subject still loads. */
  take(name: string, raw: unknown): { resource: ResourceName; key: string } | undefined {
    const resource = resourceNamed(name)
    const key = resource === undefined ? undefined : feedOf(resource)?.parse(raw)
    if (resource === undefined || key === undefined) {
      this.dropped += 1
      return undefined
    }
    this.#touch(resource, key)
    let fresh = this.#fresh.get(resource)
    if (fresh === undefined) {
      fresh = new Set()
      this.#fresh.set(resource, fresh)
    }
    fresh.add(key)
    this.rows += 1
    if (nameable.has(resource)) this.nameable.push({ resource, key, raw })
    return { resource, key }
  }

  holdBy(subject: SubjectKey, resource: ResourceName, key: string): void {
    index.hold(resource, key, subject)
  }

  letGo(subject: SubjectKey, resource: ResourceName, key: string): void {
    this.#touch(resource, key)
    index.unhold(resource, key, subject)
  }

  letGoAll(subject: SubjectKey): void {
    for (const [resource, keys] of index.rowsOf(subject)) {
      for (const key of keys) this.letGo(subject, resource, key)
    }
  }

  flush(): void {
    for (const [resource, had] of this.#had) {
      const feed = feedOf(resource)
      if (feed === undefined) continue
      const fresh = this.#fresh.get(resource)
      feed.begin()
      for (const [key, present] of had) {
        const held = index.isHeld(resource, key)
        if (held && fresh?.has(key) === true) feed.put(key, present)
        else if (!held && present) feed.remove(key)
      }
      feed.commit()
    }
    if (this.dropped > 0) {
      reportCaught(new Error(`${String(this.dropped)} subject rows did not match the contract`))
    }
  }
}

function apply(answer: SubjectsAnswer): { rows: number; dropped: number } {
  const answered = new Set(answer.subjects.map((subject) => subject.key))
  const sameEpoch = index.epoch === undefined || answer.epoch === index.epoch
  /* Another timeline: every version held is from the old one, so read those subjects whole. */
  if (!sameEpoch) {
    for (const key of index.subjects()) {
      if (answered.has(key)) continue
      index.forgetVersion(key)
      wanted.add(key)
      rereading = true
    }
  }
  index.epoch = answer.epoch

  const writes = new Writes()
  /* What each subject's rows in this answer name, to tell who holds a named row. */
  const namers = new Map<SubjectKey, Set<string>>()
  const sinceSubjects: SubjectKey[] = []

  for (const subject of answer.subjects) {
    if (subject.kind === 'missing') {
      writes.letGoAll(subject.key)
      index.forgetSubject(subject.key)
      states.set(subject.key, { kind: 'missing' })
      continue
    }
    const held = index.subject(subject.key)
    const from = askedFrom.get(subject.key)
    askedFrom.delete(subject.key)
    if (sameEpoch && held !== undefined && held.version > subject.version) {
      /*
       * Read before a write this device applied from its `wrote` while the
       * answer was on its way: it would put old rows back. Asked again.
       */
      if (from !== undefined && subject.version >= from) {
        answered.delete(subject.key)
        wanted.add(subject.key)
        continue
      }
      /*
       * Below what was held when asked: the store is behind this device (a
       * store restored to an earlier point keeps its epoch). A whole answer
       * is the truth and replaces what is held; a "since" one cannot be
       * applied over newer rows, so the subject is read whole, once.
       */
      if (subject.kind === 'since') {
        askWhole.add(subject.key)
        answered.delete(subject.key)
        wanted.add(subject.key)
        continue
      }
    }
    const named = new Set<string>()
    if (subject.kind === 'whole') {
      /* A whole answer replaces what was held: let it all go, then hold what came. */
      writes.letGoAll(subject.key)
      for (const [name, rows] of Object.entries(subject.rows)) {
        for (const raw of rows) {
          idsNamedBy(raw, named)
          const taken = writes.take(name, raw)
          if (taken !== undefined) writes.holdBy(subject.key, taken.resource, taken.key)
        }
      }
    } else {
      sinceSubjects.push(subject.key)
      for (const [name, rows] of Object.entries(subject.changed)) {
        for (const raw of rows) {
          idsNamedBy(raw, named)
          const taken = writes.take(name, raw)
          if (taken !== undefined) writes.holdBy(subject.key, taken.resource, taken.key)
        }
      }
      for (const [name, keys] of Object.entries(subject.gone)) {
        const resource = resourceNamed(name)
        if (resource === undefined) continue
        for (const key of keys) writes.letGo(subject.key, resource, key)
      }
    }
    namers.set(subject.key, named)
    index.setSubject(subject.key, { version: subject.version, access: subject.access })
    states.set(subject.key, { kind: 'ready', version: subject.version, access: subject.access })
  }

  /* The rows the answer names, taken first: who holds them is settled below. */
  const namedRows: { resource: ResourceName; key: string }[] = []
  for (const [name, rows] of Object.entries(answer.named)) {
    for (const raw of rows) {
      const taken = writes.take(name, raw)
      if (taken !== undefined) namedRows.push(taken)
    }
  }

  /*
   * A row a subject names is held by it, whichever part of the answer carried
   * it: the answer carries a row once, so a player the core holds as its own
   * and the day only names comes in the core's rows, not in `named`, and the
   * day must keep it when the core goes. What that row names in turn (a
   * player's person, a person's photo) is held too, until nothing new is named.
   */
  const holdersAtAll = [...namers.keys()]
  for (const holder of holdersAtAll) {
    const named = namers.get(holder)
    if (named === undefined) continue
    const held = new Set<string>()
    let grew = true
    while (grew) {
      grew = false
      for (const { resource, key, raw } of writes.nameable) {
        const id = `${resource}:${key}`
        if (held.has(id) || !named.has(key)) continue
        held.add(id)
        writes.holdBy(holder, resource, key)
        const before = named.size
        idsNamedBy(raw, named)
        if (named.size > before) grew = true
      }
    }
  }

  /*
   * A "since" answer also sends a named row that changed, which only an older
   * row names: it keeps the holders it has or, when no subject holds it, is
   * held by the answer's "since" subjects (else all of them). A named row a
   * subject stops naming stays until the subject is read whole or let go.
   */
  for (const { resource, key } of namedRows) {
    if (index.isHeld(resource, key)) continue
    for (const holder of sinceSubjects.length > 0 ? sinceSubjects : holdersAtAll) {
      writes.holdBy(holder, resource, key)
    }
  }

  writes.flush()

  /* A move heard while this answer was on its way: ask again for it. */
  for (const key of answered) {
    const held = index.subject(key)
    if (held !== undefined && (heardVersions.get(key) ?? 0) > held.version) wanted.add(key)
  }
  return { rows: writes.rows, dropped: writes.dropped }
}

/* --------------------------- What a write wrote --------------------------- */

/**
 * Apply what this device's own command wrote (section 6, H4): a subject held
 * at `from` under the same `access` takes `changed` and `gone` in place and
 * is at `version`; one held at another version asks "since", under another
 * `access` reads whole; one not held is left alone.
 */
export function applyWrote(wrote: readonly Wrote[]): void {
  const inPlace: SubjectsAnswer['subjects'] = []
  for (const entry of wrote) {
    const key = SubjectKey.safeParse(entry.subject)
    if (!key.success) continue
    const held = index.subject(key.data)
    if (held === undefined || held.version >= entry.version) continue
    if (held.access !== entry.access) {
      askWhole.add(key.data)
      wanted.add(key.data)
    } else if (held.version === entry.from) {
      inPlace.push({
        kind: 'since',
        key: key.data,
        version: entry.version,
        access: entry.access,
        changed: entry.changed,
        gone: entry.gone,
      })
    } else wanted.add(key.data)
  }
  const epoch = index.epoch
  if (inPlace.length > 0 && epoch !== undefined) {
    apply({ epoch, subjects: inPlace, named: {} })
  }
  changed()
  void pump()
}

/**
 * A command applied with an empty `wrote` (a repeat, applied before) or
 * refused: what it changed is not known here, so every held subject asks "since".
 */
export function askHeldAgain(): void {
  for (const key of index.subjects()) wanted.add(key)
  void pump()
}

/** Whether subjects are being read whole after another epoch: the outbox holds meanwhile. */
export function isRereading(): boolean {
  return rereading
}
