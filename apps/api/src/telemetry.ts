import type { ReadableStreamReadResult } from 'node:stream/web'
import { z } from 'zod'
import { currentRequest, note } from './context'
import { recentReports, recordEvent, type NewEvent } from './events'

/* Open to visitors too, so everything about it is bounded. */

/** The biggest batch accepted, in bytes of JSON. */
const maxBody = 32_000
/** Reports one client may have kept in ten minutes. */
const perClient = 30
/** Reports everyone together may have kept in ten minutes. */
const perEveryone = 1000
/** And per instance, per minute, before the database is even asked. */
const perInstance = 300

/** A route pattern from the client's router (`/app/$groupId/`), never a path with ids in it. */
const RoutePattern = z
  .string()
  .max(200)
  .regex(/^[\w/$.()\-{}:]*$/)
  .nullable()

const Vital = z.number().nonnegative().max(600_000).nullable()

const Count = z.number().int().min(0).max(100_000)

/** A refusal's code as the API names its errors; the client counts any other as `other`. */
const RefusalCode = z.string().regex(/^[a-z][A-Za-z]{0,30}$/)

const Report = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('error'),
    source: z.enum(['error', 'rejection', 'boundary']),
    name: z.string().max(200),
    message: z.string().max(1000),
    stack: z.string().max(4000).nullable(),
    route: RoutePattern,
    /** The last API request this page made before it, to join the two. */
    lastRequestId: z.string().max(100).nullable(),
    count: z.number().int().min(1).max(10_000),
  }),
  z.object({
    kind: z.literal('vitals'),
    route: RoutePattern,
    /** Largest contentful paint, ms. */
    lcp: Vital,
    /** Interaction to next paint, ms. */
    inp: Vital,
    /** Cumulative layout shift, unitless. */
    cls: z.number().nonnegative().max(100).nullable(),
    navigation: z.string().max(40).nullable(),
  }),
  /*
   * What the page's subject store counted, once per page as it goes, in a
   * batch of its own: an API from before this kind refuses the whole batch.
   */
  z.object({
    kind: z.literal('data'),
    route: RoutePattern,
    device: z.enum(['disk', 'memory']),
    memory: z.enum(['signedOut', 'unavailable']).nullable(),
    mode: z.enum(['starting', 'local', 'leader', 'follower']),
    /** Commands still unsent as the page went, and how long the oldest had waited, ms. */
    pending: Count,
    oldestPendingMs: Vital,
    /** Subjects read whole though held, by why. */
    rereads: z.object({ epoch: Count, behind: Count, access: Count }),
    /** Commands the API refused when the outbox sent them, by code. */
    refused: z
      .record(RefusalCode, Count)
      .refine((codes) => Object.keys(codes).length <= 9, 'Too many codes'),
    /** The page's own writes whose signal came back: how many, and ms after the answer. */
    signals: z.object({ count: Count, totalMs: z.number().int().min(0).max(1e9), maxMs: Vital }),
    prefetch: z.object({ asked: Count, kept: Count, skipped: Count, used: Count }),
    /** Times the vendor's socket subscribed but did not tell what the poll found. Optional: a page from before it has none. */
    deaf: Count.optional(),
  }),
])

const Batch = z.object({
  /** A beacon sends no headers, so the page's client id comes in the body. */
  clientId: z.string().regex(/^[\w.:-]{8,100}$/),
  commit: z.string().max(64),
  viewport: z.string().max(20),
  userAgent: z.string().max(400),
  reports: z.array(Report).min(1).max(10),
})

let windowStarted = 0
let inWindow = 0

function instanceAllows(count: number): boolean {
  const now = Date.now()
  if (now - windowStarted > 60_000) {
    windowStarted = now
    inWindow = 0
  }
  inWindow += count
  return inWindow <= perInstance
}

function answer(status: number): Response {
  return new Response(null, { status, headers: { 'cache-control': 'no-store' } })
}

/**
 * Too big, and the body left unread: the connection is closed after the
 * answer, or the caller (the web app's forward, a pool of kept connections)
 * would send its next request on one that is about to close.
 */
function unread(): Response {
  return new Response(null, {
    status: 413,
    headers: { 'cache-control': 'no-store', connection: 'close' },
  })
}

/**
 * The body as text, or null past `maxBody` bytes: read no further than that,
 * whatever `content-length` says (the web app's forward does not pass it on).
 */
async function bodyWithin(request: Request): Promise<string | null> {
  if (request.body === null) return ''
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    /* Chunks are typed loosely here: each is checked, not trusted. */
    const step: ReadableStreamReadResult<unknown> = await reader.read()
    if (step.done) break
    const chunk = step.value
    if (!(chunk instanceof Uint8Array)) {
      await reader.cancel()
      return null
    }
    size += chunk.byteLength
    if (size > maxBody) {
      await reader.cancel()
      return null
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

type Report = z.infer<typeof Report>

/** What each kind of report keeps: its event kind, and what it says. */
function eventOf(
  report: Report,
  shared: Record<string, unknown>,
): Pick<NewEvent, 'kind' | 'code' | 'message' | 'detail'> {
  switch (report.kind) {
    case 'error':
      return {
        kind: 'client.error',
        code: report.source,
        message: `${report.name}: ${report.message}`,
        detail: {
          ...shared,
          stack: report.stack,
          lastRequestId: report.lastRequestId,
          count: report.count,
        },
      }
    case 'vitals':
      return {
        kind: 'client.vitals',
        code: null,
        message: null,
        detail: {
          ...shared,
          lcp: report.lcp,
          inp: report.inp,
          cls: report.cls,
          navigation: report.navigation,
        },
      }
    case 'data': {
      const { device, memory, mode, pending, oldestPendingMs, rereads, refused, signals } = report
      return {
        kind: 'client.data',
        code: device,
        message: null,
        detail: {
          ...shared,
          device,
          memory,
          mode,
          pending,
          oldestPendingMs,
          rereads,
          refused,
          signals,
          prefetch: report.prefetch,
          deaf: report.deaf ?? 0,
        },
      }
    }
  }
}

/** Anything wrong with a batch is refused without a word kept. */
export async function receiveReports(request: Request, actor: string | null): Promise<Response> {
  const length = Number(request.headers.get('content-length') ?? 0)
  if (length > maxBody) return unread()
  const body = await bodyWithin(request)
  if (body === null) return unread()
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    note({ outcome: 'invalid' })
    return answer(400)
  }
  const batch = Batch.safeParse(parsed)
  if (!batch.success) {
    note({ outcome: 'invalid' })
    return answer(400)
  }
  const { clientId, commit, viewport, userAgent, reports } = batch.data
  if (!instanceAllows(reports.length)) {
    note({ outcome: 'limited' })
    return answer(429)
  }
  const recent = await recentReports(clientId)
  if (recent.mine + reports.length > perClient || recent.all + reports.length > perEveryone) {
    note({ outcome: 'limited' })
    return answer(429)
  }
  const context = currentRequest()
  for (const report of reports) {
    const shared = { commit, viewport, userAgent, route: report.route }
    await recordEvent({
      requestId: context?.requestId ?? null,
      traceId: context?.traceId ?? null,
      actor,
      clientId,
      route: report.route,
      command: null,
      commandId: null,
      status: null,
      ...eventOf(report, shared),
    })
  }
  return answer(204)
}
