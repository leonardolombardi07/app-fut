import { z } from 'zod'
import { currentRequest, note } from './context'
import { recentReports, recordEvent } from './events'

/*
 * `POST /api/v1/telemetry`: what browsers report about themselves (errors the
 * page did not handle, what an error boundary caught, and the page's web
 * vitals), kept in `store_events`. Open to visitors too, so everything about
 * it is bounded: the size of a batch, how many reports it holds, how long each
 * text is, and how many one client and everyone may send in ten minutes.
 */

/** The biggest batch accepted, in characters of JSON. */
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

const Report = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('error'),
    /** Where it was caught: `window.onerror`, an unhandled rejection, or an error boundary. */
    source: z.enum(['error', 'rejection', 'boundary']),
    name: z.string().max(200),
    message: z.string().max(1000),
    stack: z.string().max(4000).nullable(),
    route: RoutePattern,
    /** The last API request this page made before it, to join the two. */
    lastRequestId: z.string().max(100).nullable(),
    /** The same error again, counted instead of sent twice. */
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

/** A cheap guard against a flood before the database is asked. */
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

/** Take in a batch of reports. Anything wrong with it is refused without a word kept. */
export async function receiveReports(request: Request, actor: string | null): Promise<Response> {
  const length = Number(request.headers.get('content-length') ?? 0)
  if (length > maxBody) return answer(413)
  const body = await request.text()
  if (body.length > maxBody) return answer(413)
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
      kind: report.kind === 'error' ? 'client.error' : 'client.vitals',
      requestId: context?.requestId ?? null,
      traceId: context?.traceId ?? null,
      actor,
      clientId,
      route: report.route,
      command: null,
      commandId: null,
      status: null,
      code: report.kind === 'error' ? report.source : null,
      message: report.kind === 'error' ? `${report.name}: ${report.message}` : null,
      detail:
        report.kind === 'error'
          ? {
              ...shared,
              stack: report.stack,
              lastRequestId: report.lastRequestId,
              count: report.count,
            }
          : {
              ...shared,
              lcp: report.lcp,
              inp: report.inp,
              cls: report.cls,
              navigation: report.navigation,
            },
    })
  }
  return answer(204)
}
