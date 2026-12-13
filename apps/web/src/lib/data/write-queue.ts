/*
 * The write queue (architecture.md 19 "Writing and reading together"):
 * commands go one at a time, in order. What keeps a read from erasing a
 * write still on its way is the subjects' outbox (`subjects/outbox.ts`).
 */

let tail: Promise<unknown> = Promise.resolve()

/** Run after everything queued before it, whether that worked or not. */
export function inOrder<Result>(task: () => Promise<Result>): Promise<Result> {
  const run = tail.then(task)
  tail = run.catch(() => undefined)
  return run
}
