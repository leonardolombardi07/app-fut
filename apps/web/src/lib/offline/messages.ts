/*
 * What the page and the offline worker say to each other
 * (docs/design/offline-day.md). Types only: the worker is one classic script
 * with no imports (`apps/web/worker/sw.ts`), and the page loads nothing of it.
 */

/** A release's files, as the build lists them (`apps/web/vite/offline-worker.ts`). */
export type ReleaseList = {
  /** The commit and a hash of the lists: two builds of one commit that differ are two releases. */
  release: string
  /** The one page served for every address under `/app`. */
  page: string
  /** What the app needs to open: fetched whole when the worker installs. */
  shell: readonly string[]
  /** What the screens of a day need beyond the shell: fetched once a day is held. */
  day: readonly string[]
}

export type ToWorker =
  /** Answered with a `Status`, on the port sent along. */
  | { kind: 'status' }
  /**
   * Waiting commands or a live held day: no release takes over meanwhile.
   * `owed` is whether the outbox holds anything at all, said once the device's
   * outbox was read: a worker whose server stopped serving it stays until
   * nothing is owed.
   */
  | { kind: 'busy'; busy: boolean; owed?: boolean }
  /** Ask the server now whether it still serves a worker: a page left open never navigates. */
  | { kind: 'look' }
  /**
   * What this device holds for the account: whether any day is held (its code
   * is then kept) and exactly the faces to keep; every other face goes.
   */
  | { kind: 'held'; account: string; day: boolean; faces: readonly string[] }
  /** Sign-out: nothing of the account stays. */
  | { kind: 'forget' }
  /** This page is about to load again: it does not count as another tab. */
  | { kind: 'leaving' }

export type Status = {
  kind: 'status'
  /** The release whose page is served. */
  inUse: string | null
  /** A newer release, whole on the device, waiting for an open. */
  aside: string | null
  /** Whether the day's code is whole for the release in use. */
  dayKept: boolean
  facesKept: number
  facesWanted: number
}

/** Told to every page when what is kept changes, and when a release is set aside. */
export type FromWorker = Status
