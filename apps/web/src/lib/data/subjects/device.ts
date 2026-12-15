import {
  type BrowserWASQLiteDatabase,
  type PersistedCollectionPersistence,
  type persistedCollectionOptions,
} from '@tanstack/browser-db-sqlite-persistence'
import { reportCaught } from '@/lib/telemetry'
import { tabGeneration } from './leader'

/*
 * Where the subject rows are kept on the device (docs/design/data-loading.md
 * section 9, D2 piece 6): one SQLite file in the origin's private file system
 * (OPFS) per account, shared by its tabs through the library's coordinator.
 * The package and its worker load on demand, never with the first script.
 * Where the browser has no such storage the rows live in memory as before,
 * and that is reported once.
 */

export type Device =
  | {
      kind: 'kept'
      account: string
      persistence: PersistedCollectionPersistence
      /** The package's own wrapper, handed over so nothing imports the package statically. */
      persisted: typeof persistedCollectionOptions
      /** Closes the file and lets the tabs' coordination go. */
      close: () => Promise<void>
    }
  | { kind: 'memory'; account: string; why: string }

/**
 * Files of this app's subjects, of any build: one per account, protocol and
 * kept format (`keptFormat` in `@repo/domain`). A file of another protocol or
 * format is removed at start (`forgetFiles`), so its subjects are read whole.
 */
const filePrefix = 'subjects-'
const poolPrefix = '.ahp-'

function fileOf(account: string): string {
  /* An id is plain text today; whatever it holds, the name stays a safe file name. */
  return `${filePrefix}${tabGeneration}-${account.replace(/[^A-Za-z0-9-]/g, '_')}`
}

let reportedMemory = false

/** The file's `user_version` once what was deleted before `secure_delete` has been wiped. */
const wipedVersion = 1

/**
 * What the device lets go is gone from the file, not left in its free space:
 * a subject the rules no longer send (a vote's scores under decision 60, a
 * receipt, another's ballot) is dropped on the first start after a release,
 * and SQLite would otherwise keep the bytes until overwritten. Every delete
 * and rewrite from now on is zeroed; what was freed before is wiped once per
 * file. A file another tab holds is wiped at a later start.
 */
async function wipeWhatIsDeleted(database: BrowserWASQLiteDatabase): Promise<void> {
  await database.execute('PRAGMA secure_delete = ON')
  try {
    const [row] = await database.execute<{ user_version: number }>('PRAGMA user_version')
    if ((row?.user_version ?? 0) >= wipedVersion) return
    await database.execute('VACUUM')
    await database.execute(`PRAGMA user_version = ${String(wipedVersion)}`)
  } catch (error) {
    reportCaught(error)
  }
}

/** Open the account's file; memory where the browser cannot keep one. */
export async function openDevice(account: string): Promise<Device> {
  try {
    const {
      BrowserCollectionCoordinator,
      createBrowserWASQLitePersistence,
      openBrowserWASQLiteOPFSDatabase,
      persistedCollectionOptions: persisted,
    } = await import('@tanstack/browser-db-sqlite-persistence')
    const database = await openBrowserWASQLiteOPFSDatabase({
      databaseName: `${fileOf(account)}.sqlite`,
    })
    await wipeWhatIsDeleted(database)
    const coordinator = new BrowserCollectionCoordinator({ dbName: fileOf(account) })
    /* A collection whose schema changed is emptied and read again (its markers go with it). */
    const persistence = createBrowserWASQLitePersistence({
      database,
      coordinator,
      schemaMismatchPolicy: 'sync-present-reset',
    })
    return {
      kind: 'kept',
      account,
      persistence,
      persisted,
      close: async () => {
        coordinator.dispose()
        await database.close?.()
      },
    }
  } catch (error) {
    if (!reportedMemory) {
      reportedMemory = true
      reportCaught(error)
    }
    return { kind: 'memory', account, why: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * Remove kept files: every account's but `keep`, or all of them, and those of
 * other protocols. A file another tab still has open is left, and removed by
 * the next start.
 */
export async function forgetFiles(keep?: string): Promise<string[]> {
  const removed: string[] = []
  if (typeof navigator === 'undefined') return removed
  const kept = keep === undefined ? undefined : fileOf(keep)
  try {
    const root = await navigator.storage.getDirectory()
    for await (const name of root.keys()) {
      /* wa-sqlite's pool of temporary files: empty, removed with the rest when nothing is kept. */
      const pool = keep === undefined && name.startsWith(poolPrefix)
      if (!name.startsWith(filePrefix) && !pool) continue
      if (kept !== undefined && name.startsWith(`${kept}.`)) continue
      try {
        await root.removeEntry(name, { recursive: true })
        removed.push(name)
      } catch {
        /* Open in another tab: the next start removes it. */
      }
    }
  } catch (error) {
    reportCaught(error)
  }
  return removed
}
