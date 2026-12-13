import { type FromWorker, type Status, type ToWorker } from './messages'

/*
 * The page's side of its talk with the offline worker
 * (docs/design/offline-day.md). Where there is no worker (a browser without
 * them, `pnpm dev`, the prototype) every call does nothing and no status ever
 * comes: the app is then as it was before the worker existed.
 */

function container(): ServiceWorkerContainer | undefined {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator
    ? navigator.serviceWorker
    : undefined
}

/** The worker for this page, once one is active; none where nothing was registered. */
async function active(): Promise<ServiceWorker | undefined> {
  const workers = container()
  if (workers === undefined) return undefined
  if (workers.controller !== null) return workers.controller
  /* Only a page that already has a registration waits for it: `ready` never settles otherwise. */
  const registration = await workers.getRegistration()
  if (registration === undefined) return undefined
  return (await workers.ready).active ?? undefined
}

export function tell(message: ToWorker): void {
  void active().then(
    (worker) => {
      worker?.postMessage(message)
    },
    () => undefined,
  )
}

function isStatus(value: unknown): value is Status {
  return typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'status'
}

const answerMs = 3000

/** What the worker keeps now; `undefined` where there is no worker or it does not answer. */
export async function askStatus(): Promise<Status | undefined> {
  const worker = await active().catch(() => undefined)
  if (worker === undefined) return undefined
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const timer = setTimeout(() => {
      resolve(undefined)
    }, answerMs)
    channel.port1.onmessage = (event: MessageEvent<unknown>) => {
      clearTimeout(timer)
      resolve(isStatus(event.data) ? event.data : undefined)
    }
    const ask: ToWorker = { kind: 'status' }
    worker.postMessage(ask, [channel.port2])
  })
}

const listeners = new Set<(status: FromWorker) => void>()
let listening = false

/** Called whenever the worker says what it keeps changed. */
export function onStatus(listener: (status: FromWorker) => void): () => void {
  listeners.add(listener)
  const workers = container()
  if (!listening && workers !== undefined) {
    listening = true
    workers.addEventListener('message', (event: MessageEvent<unknown>) => {
      if (!isStatus(event.data)) return
      for (const each of listeners) each(event.data)
    })
  }
  return function stop() {
    listeners.delete(listener)
  }
}
