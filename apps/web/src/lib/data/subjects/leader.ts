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

const lockName = `subjects-leader-v${String(tabProtocol)}`
const tabPrefix = `subjects-tab-v${String(tabProtocol)}-`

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

export function startLeading(): void {
  if (started) return
  started = true
  /* A browser without Web Locks has one tab as far as this app can tell. */
  if (typeof navigator === 'undefined' || !('locks' in navigator)) {
    become('leader')
    return
  }
  void navigator.locks.request(`${tabPrefix}${tabId}`, holdForever)
  /* Taken at once when free; else this tab follows and waits its turn. */
  void navigator.locks.request(lockName, { ifAvailable: true }, (lock) => {
    if (lock !== null) return lead()
    become('follower')
    void navigator.locks.request(lockName, lead)
    return undefined
  })
}

/** Resolves once this tab knows whether it leads. */
export function roleKnown(): Promise<Role> {
  startLeading()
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
