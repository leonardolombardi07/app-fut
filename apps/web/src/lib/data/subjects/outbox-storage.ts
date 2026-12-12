import { type ResourceName } from '@repo/domain'

/*
 * Where waiting commands are kept (docs/design/data-loading.md section 6):
 * IndexedDB, apart from the rows, so a command outlives a closed tab, a
 * restart and a reset of the device's copy of the rows. Every tab of the
 * device reads and writes the same store; only the leader sends.
 */

/** One row a command writes over the confirmed ones: put whole, or removed by key. */
export type Mutation =
  | { resource: ResourceName; put: unknown }
  | { resource: ResourceName; remove: string }

export type Waiting = {
  /** Assigned by the store, in the order commands were made on this device, across tabs. */
  seq?: number
  commandId: string
  /** The account that made it: never sent while another is signed in (the input carries no actor). */
  account: string
  name: string
  input: unknown
  rows: Mutation[]
  madeAt: number
}

const databaseName = 'outbox'
const storeName = 'waiting'

let opening: Promise<IDBDatabase> | undefined

function requested<Result>(request: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result)
    }
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB request failed'))
    }
  })
}

function database(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(storeName, {
        keyPath: 'seq',
        autoIncrement: true,
      })
      store.createIndex('commandId', 'commandId', { unique: true })
      store.createIndex('account', 'account')
    }
    request.onsuccess = () => {
      resolve(request.result)
    }
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB did not open'))
    }
  }).catch((error: unknown) => {
    /* Tried again on the next use: a private window may refuse once. */
    opening = undefined
    throw error
  })
  return opening
}

/** Keep a command; resolves once it is stored, so a tab closed after this keeps it. */
export async function keep(waiting: Waiting): Promise<void> {
  const db = await database()
  const transaction = db.transaction(storeName, 'readwrite')
  transaction.objectStore(storeName).add(waiting)
  await done(transaction)
}

/** An account's waiting commands, in the order they were made. */
export async function waitingFor(account: string): Promise<Waiting[]> {
  const db = await database()
  const store = db.transaction(storeName).objectStore(storeName)
  const rows = await requested(store.index('account').getAll(account))
  return rows.filter(isWaiting).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0))
}

/** One command, wherever it was made. */
export async function waitingOne(commandId: string): Promise<Waiting | undefined> {
  const db = await database()
  const store = db.transaction(storeName).objectStore(storeName)
  const row: unknown = await requested(store.index('commandId').get(commandId))
  return isWaiting(row) ? row : undefined
}

/** Forget commands that have an outcome. */
export async function forget(commandIds: readonly string[]): Promise<void> {
  if (commandIds.length === 0) return
  const db = await database()
  const transaction = db.transaction(storeName, 'readwrite')
  const index = transaction.objectStore(storeName).index('commandId')
  for (const commandId of commandIds) {
    const request = index.openCursor(commandId)
    request.onsuccess = () => {
      request.result?.delete()
    }
  }
  await done(transaction)
}

function done(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => {
      resolve()
    }
    transaction.onerror = () => {
      reject(transaction.error ?? new Error('IndexedDB transaction failed'))
    }
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('IndexedDB transaction aborted'))
    }
  })
}

/* What another build stored may not be this shape: such a row is left alone. */
function isWaiting(row: unknown): row is Waiting {
  return (
    typeof row === 'object' &&
    row !== null &&
    typeof Reflect.get(row, 'commandId') === 'string' &&
    typeof Reflect.get(row, 'account') === 'string' &&
    typeof Reflect.get(row, 'name') === 'string' &&
    Array.isArray(Reflect.get(row, 'rows'))
  )
}
