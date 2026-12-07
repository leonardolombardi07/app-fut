import { randomUUID, timingSafeEqual } from 'node:crypto'
import { PersonName, Player } from '@repo/domain'
import { z } from 'zod'
import { signInPath } from '@/lib/data/wire'
import { note } from './context'
import { listCommands, listEvents, pruneEvents, type Search } from './events'
import { observe } from './observe'
import { createTables } from './schema'
import { createSignIn } from './session'
import { NotConfigured, database } from './sql'
import { exportAll, operate, read } from './store'

/*
 * What the operator does from outside the app, with `ADMIN_TOKEN`: create the
 * tables, add a person who can sign in, make a sign-in link, read the command
 * log and what went wrong (`docs/operations.md`), and take everything out. `apps/web/scripts/backend.mjs` wraps these calls. There is
 * no sign-up yet: people exist because an organizer or the operator added them.
 */

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

function allowed(request: Request): boolean {
  const expected = process.env.ADMIN_TOKEN
  if (expected === undefined || expected === '') throw new NotConfigured('ADMIN_TOKEN')
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  const wanted = Buffer.from(`Bearer ${expected}`)
  return given.byteLength === wanted.byteLength && timingSafeEqual(given, wanted)
}

const NewPerson = z.object({
  firstName: PersonName,
  lastName: PersonName.optional(),
})

const LinkFor = z.object({ playerId: z.string().min(1) })

async function body(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}

/** A sign-in link's path. The caller knows the origin it reached the server by. */
/** At most this many entries per answer; the newest ones. */
const maxLimit = 500

const SearchParams = z.object({
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  actor: z.string().min(1).max(100).optional(),
  name: z.string().min(1).max(100).optional(),
  command: z.string().min(1).max(100).optional(),
  request: z.string().min(1).max(100).optional(),
  kind: z.string().min(1).max(40).optional(),
  limit: z.coerce.number().int().min(1).max(maxLimit).default(50),
})

/** A search from the query string, or why it is not one. */
function searchOf(url: URL): Search | string {
  const parsed = SearchParams.safeParse(Object.fromEntries(url.searchParams))
  if (!parsed.success) return parsed.error.message
  const { command, ...rest } = parsed.data
  return { ...rest, commandId: command }
}

async function signInFor(playerId: string): Promise<string> {
  return `${signInPath}/${await createSignIn(playerId)}`
}

async function answer(request: Request): Promise<Response> {
  if (!allowed(request)) return json(401, { error: 'Wrong or missing admin token' })
  note({ caller: 'operator' })
  const url = new URL(request.url)
  const action = url.pathname.replace(/^\/api\/admin\//, '')
  const { method } = request

  if (action === 'setup' && method === 'POST') {
    await createTables(database())
    await pruneEvents(true)
    return json(200, { ok: true })
  }

  if ((action === 'commands' || action === 'events') && method === 'GET') {
    const search = searchOf(url)
    if (typeof search === 'string') return json(400, { error: search })
    return json(
      200,
      action === 'commands'
        ? { commands: await listCommands(search) }
        : { events: await listEvents(search) },
    )
  }

  if (action === 'people' && method === 'GET') {
    const { result } = await read((_backend, db) =>
      db.rows('players').map((player) => ({
        id: player.id,
        firstName: player.firstName,
        lastName: player.lastName,
        nickname: player.nickname,
      })),
    )
    return json(200, { people: result })
  }

  if (action === 'people' && method === 'POST') {
    const input = NewPerson.safeParse(await body(request))
    if (!input.success) return json(400, { error: input.error.message })
    const player = Player.parse({
      id: randomUUID(),
      ...input.data,
      /* They sign in, so the profile is theirs: nobody has to claim it. */
      account: { kind: 'claimed', identityVerified: false },
      ageBand: 'adult',
    })
    await operate((db) => {
      db.put('players', player)
      return ['players']
    })
    return json(200, { playerId: player.id, signIn: await signInFor(player.id) })
  }

  if (action === 'links' && method === 'POST') {
    const input = LinkFor.safeParse(await body(request))
    if (!input.success) return json(400, { error: input.error.message })
    const { result: known } = await read((_backend, db) =>
      Boolean(db.get('players', input.data.playerId)),
    )
    if (!known) return json(404, { error: 'No such player' })
    return json(200, {
      playerId: input.data.playerId,
      signIn: await signInFor(input.data.playerId),
    })
  }

  if (action === 'export' && method === 'GET') {
    return json(200, await exportAll())
  }

  return json(404, { error: 'No such action' })
}

async function answerSafely(request: Request): Promise<Response> {
  try {
    return await answer(request)
  } catch (error) {
    if (error instanceof NotConfigured) {
      note({ outcome: 'unavailable' })
      return json(503, { error: error.message })
    }
    /* Written down by `observe`, with its stack. */
    note({ error })
    return json(500, { error: error instanceof Error ? error.message : 'Failed' })
  }
}

/** `/api/admin/**`, observed. Never throws. */
export function handleAdmin(request: Request): Promise<Response> {
  return observe(request, () => answerSafely(request))
}
