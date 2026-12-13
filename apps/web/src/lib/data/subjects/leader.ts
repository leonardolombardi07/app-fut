import { keptFormat } from '@repo/domain'

/*
 * Which of this browser's tabs leads (docs/design/data-loading.md section 16,
 * decision 12's condition, H2): the one holding a Web Lock, kept until the tab
 * closes, when the next waiting tab takes it. Where rows are kept on the
 * device (D2 piece 6) only the leader runs the subject store; the other tabs
 * read the rows it writes and forward what they open. Each tab also holds a
 * lock of its own, so the leader can tell which tabs are still open and let
 * go what a closed one held.
 */

/*
 * The protocol between tabs, in every name they share: a tab left open across
 * a release that changed it neither leads nor follows the new build's tabs,
 * nor writes their file (`device.ts`).
 */
export const tabProtocol = 1

/*
 * What tabs of one build share, in every name: the protocol and the kept
 * format (`keptFormat`), which names the file the leader writes. A tab of a
 * build that keeps another format must neither follow a leader writing a file
 * it does not read nor be followed by one: each leads its own generation.
 * The outbox is shared across builds instead (one database, one sender at a
 * time: `outbox.ts`).
 */
export const tabGeneration = `v${String(tabProtocol)}-k${keptFormat}`

/*
 * One leader per account as well as per generation: the tabs of an account
 * talk on a channel of their own (`store.ts`), so a tab that followed a leader
 * signed in as someone else would wait for rows that never come. Two people
 * on one browser each get a leader; a tab that changes account reloads.
 */
function lockNameOf(account: string): string {
  return `subjects-leader-${tabGeneration}-${account}`
}
const tabPrefix = `subjects-tab-${tabGeneration}-`

export type Role = 'unknown' | 'leader' | 'follower'

let role: Role = 'unknown'
let started = false
const leadingListeners = new Set<() => void>()
const roleListeners = new Set<() => void>()

/** This tab's id for the other tabs, for its life. */
export const tabId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export function isLeading(): boolean {
  return role === 'leader'
}

export function roleNow(): Role {
  return role
}

/** Called when this tab comes to lead. */
export function onLeading(listener: () => void): () => void {
  leadingListeners.add(listener)
  return function stop() {
    leadingListeners.delete(listener)
  }
}

/** Called when the role is first known and whenever it changes. */
export function onRole(listener: () => void): () => void {
  roleListeners.add(listener)
  return function stop() {
    roleListeners.delete(listener)
  }
}

function become(next: Role): void {
  if (role === next) return
  role = next
  if (next === 'leader') for (const listener of leadingListeners) listener()
  for (const listener of roleListeners) listener()
}

function holdForever(): Promise<never> {
  return new Promise<never>(() => {
    /* Never settled: the lock goes when the tab does. */
  })
}

function lead(): Promise<never> {
  become('leader')
  return holdForever()
}

/** Start taking part in the account's choice of leader; once per tab, for its account then. */
export function startLeading(account: string): void {
  if (started) return
  started = true
  /* A browser without Web Locks has one tab as far as this app can tell. */
  if (typeof navigator === 'undefined' || !('locks' in navigator)) {
    become('leader')
    return
  }
  void navigator.locks.request(`${tabPrefix}${tabId}`, holdForever)
  /* Taken at once when free; else this tab follows and waits its turn. */
  const lockName = lockNameOf(account)
  void navigator.locks.request(lockName, { ifAvailable: true }, (lock) => {
    if (lock !== null) return lead()
    become('follower')
    void navigator.locks.request(lockName, lead)
    return undefined
  })
}

/** Resolves once this tab knows whether it leads. */
export function roleKnown(account: string): Promise<Role> {
  startLeading(account)
  if (role !== 'unknown') return Promise.resolve(role)
  return new Promise((resolve) => {
    const stop = onRole(() => {
      stop()
      resolve(role)
    })
  })
}

/** The tabs still open, by the locks they hold; `undefined` where the browser cannot say. */
export async function openTabs(): Promise<Set<string> | undefined> {
  if (typeof navigator === 'undefined' || !('locks' in navigator)) return undefined
  const state = await navigator.locks.query()
  const tabs = new Set<string>()
  for (const lock of [...(state.held ?? []), ...(state.pending ?? [])]) {
    if (lock.name?.startsWith(tabPrefix) === true) tabs.add(lock.name.slice(tabPrefix.length))
  }
  return tabs
}
