import { type ResourceName } from '@repo/domain'

/*
 * What makes optimistic writes safe next to realtime.
 *
 * 1. Commands reach the API one at a time, in the order they were made. A goal
 *    before its scorer, a team edit before the edit that builds on it (team
 *    edits are compare-and-set), an undo after what it undoes.
 * 2. A read never erases a write still on its way. While a resource has local
 *    writes in flight its reads wait, and a read that such a write overtook is
 *    made again.
 */

let tail: Promise<unknown> = Promise.resolve()

/** Run after everything queued before it, whether that worked or not. */
export function inOrder<Result>(task: () => Promise<Result>): Promise<Result> {
  const run = tail.then(task)
  tail = run.catch(() => undefined)
  return run
}

type Writes = {
  inFlight: number
  /** Counts writes, so a read can tell whether one began while it was out. */
  version: number
  waiting: (() => void)[]
}

const writes = new Map<ResourceName, Writes>()

function writesTo(resource: ResourceName): Writes {
  let entry = writes.get(resource)
  if (!entry) {
    entry = { inFlight: 0, version: 0, waiting: [] }
    writes.set(resource, entry)
  }
  return entry
}

/** Mark local writes in flight. Call the result once the API has answered. */
export function beginWrite(resources: readonly ResourceName[]): () => void {
  for (const resource of resources) {
    const entry = writesTo(resource)
    entry.inFlight += 1
    entry.version += 1
  }
  let ended = false
  return function endWrite() {
    if (ended) return
    ended = true
    for (const resource of resources) {
      const entry = writesTo(resource)
      entry.inFlight -= 1
      if (entry.inFlight > 0) continue
      for (const resume of entry.waiting.splice(0)) resume()
    }
  }
}

/** Read a resource as the API has it once this client's writes are in it. */
export async function readSettled<Rows>(
  resource: ResourceName,
  read: () => Promise<Rows>,
): Promise<Rows> {
  const entry = writesTo(resource)
  for (;;) {
    while (entry.inFlight > 0) {
      await new Promise<void>((resume) => {
        entry.waiting.push(resume)
      })
    }
    const { version } = entry
    const rows = await read()
    /* A write that began meanwhile is not in these rows. */
    if (entry.version === version) return rows
  }
}
