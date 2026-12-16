import { randomUUID, timingSafeEqual } from 'node:crypto'
import {
  Instant,
  PersonName,
  Player,
  commandNames,
  idErased,
  isMinorOn,
  operatorCommands,
  resourceNames,
  type ResourceName,
} from '@repo/domain'
import { z } from 'zod'
import { accountOfPlayer, createClaim } from './account'
import { authConfig } from './auth'
import { note, writeLine } from './context'
import { newEntityId } from './entity-id'
import { listCommands, listEvents, pruneEvents, type Search } from './events'
import { type Channel } from './channel'
import { observe } from './observe'
import { Behind, ensureNotBehind } from './migrations'
import { NotConfigured, database } from './sql'
import {
  Importing,
  Outdated,
  ReplayRefused,
  changeEpoch,
  execute,
  operate,
  read,
  readFile,
  replay,
  runUpgrades,
  upgradesRun,
} from './store'
import {
  ImportBody,
  ImportRefused,
  exportPart,
  importFile,
  importPart,
  isExportPart,
} from './transfer'
import { upgrades } from './upgrades'

/*
 * What the operator does from outside the app, with `ADMIN_TOKEN`: add a
 * person, make a claim link, read the command log and what
 * went wrong, run the release's row upgrades, take everything out and load it
 * into an empty database, and after a restore send commands again and start a
 * new epoch (`docs/operations.md`). `apps/api/scripts/backend.mjs` wraps
 * these calls. The tables themselves are made by `scripts/migrate.mjs`, never
 * here. There is no sign-up yet: people exist because an organizer or the
 * operator added them.
 */

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

/** Whether this instance already said its admin token is short: once is enough. */
let warnedShort = false

function allowed(request: Request): boolean {
  const expected = process.env.ADMIN_TOKEN
  if (expected === undefined || expected === '') throw new NotConfigured('ADMIN_TOKEN')
  /*
   * A warning, never a refusal: refusing would stop the nightly export and the
   * next release on a deployment whose token is short. Neither its value nor
   * its length is written.
   */
  if (expected.length < 32 && !warnedShort) {
    warnedShort = true
    writeLine({
      level: 'warn',
      event: 'admin.tokenShort',
      message: 'ADMIN_TOKEN is shorter than 32 characters: rotate it (docs/operations.md)',
    })
  }
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  const wanted = Buffer.from(`Bearer ${expected}`)
  return given.byteLength === wanted.byteLength && timingSafeEqual(given, wanted)
}

const NewPerson = z.object({
  firstName: PersonName,
  lastName: PersonName.optional(),
})

const LinkFor = z.object({ playerId: z.string().min(1), rebind: z.boolean().optional() })

/** A command as the log (or an export of it) has it. */
const LoggedCommand = z.object({
  commandId: z.string().min(1),
  name: z.string().min(1),
  actor: z.string().nullable(),
  at: z.iso.datetime(),
  /* The export keeps both as the text that was stored. */
  body: z.string(),
  minted: z.string(),
  /* Through what it first came; absent in logs from before package 5. */
  channel: z.enum(['web', 'operator', 'agent']).nullish(),
  client: z.string().nullish(),
  /* The epoch of the store the export was taken from: the timeline that was lost. */
  lostEpoch: z.string().min(1),
})

function channelOf(
  kind: 'web' | 'operator' | 'agent' | null | undefined,
  client: string | null | undefined,
): { channel?: Channel } {
  if (kind === 'agent') return { channel: { kind, client: client ?? 'unknown' } }
  return kind === 'web' || kind === 'operator' ? { channel: { kind } } : {}
}

function strings(encoded: string): string[] {
  const parsed: unknown = JSON.parse(encoded)
  return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : []
}

async function body(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}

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

/**
 * A claim link's path for a player: whoever opens it signed in becomes that
 * player (`account.ts`). The operator's only way to let someone in: the
 * first organizer, and, with `rebind`, someone who lost their address.
 */
/**
 * A new claim link for a player: `signIn`, its path, as every API so far
 * has answered, and `claimLink`, the whole link on the web app's address
 * (`AUTH_URL`), the one origin its sign-in accepts. This API may be reached
 * by its own address, which is not where people sign in, so only it can say
 * where the link goes (C27.19). No `claimLink` where nobody signs in.
 */
async function claimFor(
  playerId: string,
  rebind = false,
): Promise<{ signIn: string; claimLink?: string }> {
  const { path } = await createClaim(playerId, 'operator', rebind ? 'rebind' : 'claim')
  const site = authConfig()?.url
  return site === undefined ? { signIn: path } : { signIn: path, claimLink: `${site}${path}` }
}

async function answer(request: Request): Promise<Response> {
  if (!allowed(request)) return json(401, { error: 'Wrong or missing admin token' })
  note({ caller: 'operator' })
  const url = new URL(request.url)
  const action = url.pathname.replace(/^\/api\/admin\//, '')
  const { method } = request

  /* Nothing here runs on tables that are not there: migrate first. */
  await ensureNotBehind()

  if (action === 'setup' && method === 'POST') {
    /*
     * The first migration makes the store's one row; this only makes sure of
     * it (a table emptied by hand) and clears old events. Safe to repeat.
     */
    await database().query(
      'INSERT INTO store_meta (id, seq) VALUES (1, 0) ON CONFLICT (id) DO NOTHING',
    )
    /* A store that never held anything starts on the typed tables: there is nothing to move. */
    await database().query(
      `UPDATE store_meta SET engine = 'typed', typed_seq = 0
       WHERE id = 1 AND seq = 0 AND engine = 'rows' AND importing IS NULL`,
    )
    await pruneEvents(true)
    return json(200, { ok: true })
  }

  if (action === 'upgrades' && method === 'POST') {
    const applied = await runUpgrades(upgrades)
    return json(200, { applied, known: upgrades.length })
  }

  if (action === 'upgrades' && method === 'GET') {
    const run = new Set(await upgradesRun())
    return json(200, {
      known: upgrades.map((upgrade) => upgrade.name),
      pending: upgrades.map((upgrade) => upgrade.name).filter((name) => !run.has(name)),
    })
  }

  /* What the simulated checks wrote before the API refused them (C23.6, `simulated.ts`). */
  if (action === 'simulated' && method === 'GET') {
    const { countSimulated } = await import('./simulated')
    return json(200, await countSimulated())
  }

  if (action === 'simulated/reverse' && method === 'POST') {
    const { ReverseOwnPix, reverseOwnPix } = await import('./simulated')
    const input = ReverseOwnPix.safeParse(await body(request))
    if (!input.success) return json(400, { error: input.error.message })
    const answer = await reverseOwnPix(input.data)
    if ('reason' in answer) {
      const said = {
        notFound: 'No such ledger entry',
        notOwnPix: 'Not a Pix payment to the pot recorded by its own payer',
        superseded: 'Already reversed or replaced: it counts for nothing',
        notOrganizer: 'The one named with --as is not an organizer of its group',
      }[answer.reason]
      return json(409, { error: said, reason: answer.reason })
    }
    return json(200, answer)
  }

  /*
   * Day 8 of each request to be erased, and the finish of every erasure the
   * log holds (C27.14, `erasure.ts`): daily from `erasures.yml`. `through`
   * stops after a step, as a cut would; the next run finishes it.
   */
  if (action === 'erasures/run' && method === 'POST') {
    const { erasureSteps, runErasures } = await import('./erasure')
    const input = z
      .object({ through: z.enum(erasureSteps).optional() })
      .optional()
      .safeParse(await body(request))
    if (!input.success) return json(400, { error: input.error.message })
    const through = input.data?.through
    return json(200, await runErasures(through === undefined ? {} : { through }))
  }

  /*
   * The operator's door for erasures (C27.14 P5): what is waiting or being
   * finished, an erasure now, forgetting a guest for a family, and an
   * organizer for a group. The procedures: docs/operations.md, "Erasures".
   */
  if (action === 'erasures' && method === 'GET') {
    const { erasuresList } = await import('./erasure')
    return json(200, await erasuresList())
  }
  if (action === 'erasures/reapply' && method === 'POST') {
    const { ListedErasure, reapplyErasures } = await import('./erasure')
    const input = z
      .object({ listed: z.array(ListedErasure).max(10000) })
      .safeParse(await body(request))
    if (!input.success) return json(400, { error: input.error.message })
    const { endEverySession } = await import('./account')
    const answer = await reapplyErasures(input.data.listed, endEverySession)
    return json('done' in answer ? 409 : 200, answer)
  }
  if (
    (action === 'erasures/now' ||
      action === 'erasures/forget' ||
      action === 'erasures/organizer') &&
    method === 'POST'
  ) {
    const { eraseNow, forgetAs, organizerFor } = await import('./erasure')
    const reason = z.string().trim().min(1).max(200)
    const raw = await body(request)
    if (action === 'erasures/now') {
      const input = z
        .object({ personId: z.string(), reason, leaveGroups: z.boolean().default(false) })
        .safeParse(raw)
      if (!input.success) return json(400, { error: input.error.message })
      const { endEverySession } = await import('./account')
      const answer = await eraseNow(
        input.data.personId,
        input.data.reason,
        input.data.leaveGroups,
        endEverySession,
      )
      return json(answer.done ? 200 : 409, answer)
    }
    if (action === 'erasures/forget') {
      const input = z.object({ playerId: z.string(), as: z.string(), reason }).safeParse(raw)
      if (!input.success) return json(400, { error: input.error.message })
      const answer = await forgetAs(input.data.playerId, input.data.as, input.data.reason)
      return json(answer.done ? 200 : 409, answer)
    }
    const input = z.object({ groupId: z.string(), playerId: z.string(), reason }).safeParse(raw)
    if (!input.success) return json(400, { error: input.error.message })
    const answer = await organizerFor(input.data.groupId, input.data.playerId, input.data.reason)
    return json(answer.done ? 200 : 409, answer)
  }

  /*
   * Bringing back what was deleted, on request (C30.3): one of the operator's
   * commands (`operatorCommands`), run as someone who may (an organizer of its
   * group), on the operator's channel. The app and assistants are refused them.
   */
  if (action === 'restore' && method === 'POST') {
    const input = z
      .object({ command: z.string(), input: z.unknown(), as: z.string().min(1) })
      .safeParse(await body(request))
    if (!input.success) return json(400, { error: input.error.message })
    const command = commandNames.find((name) => name === input.data.command)
    if (command === undefined || !operatorCommands.has(command)) {
      return json(400, { error: `Not a restore the operator sends: ${input.data.command}` })
    }
    const commandId = randomUUID()
    const answer = await execute(
      command,
      { commandId, input: input.data.input },
      input.data.as,
      null,
      commandId,
      { kind: 'operator' },
    )
    if (answer.status === 204) return json(200, { done: true, command })
    const said = 'body' in answer && 'error' in answer.body ? answer.body.error.message : ''
    return json(answer.status, { error: `${command} was refused: ${said}` })
  }

  /* The daily trim of the subjects' change log (docs/backend.md, "Reading by subject"). */
  if (action === 'subjects/prune' && method === 'POST') {
    const { pruneSubjectLog } = await import('./subjects')
    return json(200, await pruneSubjectLog())
  }

  /*
   * What the scoped runner's shadow saw (C22.8 step 6, `shadow.ts`): counts by
   * command name, the money and trust commands not seen, and whether the window
   * is clean. `days` 1 to 30 (events are kept 30), 7 by default.
   */
  if (action === 'shadow' && method === 'GET') {
    const asked = Number(url.searchParams.get('days') ?? '7')
    if (!Number.isInteger(asked) || asked < 1 || asked > 30) {
      return json(400, { error: 'days is a whole number from 1 to 30' })
    }
    const { shadowReport } = await import('./shadow')
    return json(200, await shadowReport(asked))
  }

  /* The typed store (docs/operations.md, "Moving to the typed store"). */
  if (action === 'store' && method === 'GET') {
    const typed = await import('./typed-store')
    return json(200, await typed.storeState(database()))
  }

  if (action === 'store/verify' && method === 'GET') {
    /*
     * Both digests, read in one snapshot: equal means the typed tables hold what `store_rows` holds.
     * Typed tables behind `store_rows` (an import not yet synced) are not compared at all: every
     * resource would differ, and a list of differences read in part looks like a lost table.
     */
    const typed = await import('./typed-store')
    const answer = await database().transaction(async (tx) => {
      await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
      const state = await typed.storeState(tx)
      if (state.typedSeq < state.seq) {
        return { ...state, compared: false, same: false, unsynced: state.seq - state.typedSeq }
      }
      const rows = await typed.rowsDigest(tx)
      const tables = await typed.typedDigest(tx)
      const scopes = await typed.scopeProblems(tx)
      const differ = Object.keys({ ...rows.counts, ...tables.counts })
        .filter((name) => rows.counts[name] !== tables.counts[name])
        .sort()
      return {
        ...state,
        compared: true,
        same: rows.digest === tables.digest && scopes.count === 0,
        rows,
        typed: tables,
        differ,
        scopes,
      }
    })
    return json(200, answer)
  }

  if (action === 'store/move' && method === 'POST') {
    const typed = await import('./typed-store')
    return json(200, await typed.moveToTyped())
  }

  if (action === 'store/back' && method === 'POST') {
    const typed = await import('./typed-store')
    /* `?webRolledBack=1`: the operator says the web build that reads by subject no longer serves. */
    const webRolledBack = new URL(request.url).searchParams.get('webRolledBack') === '1'
    return json(200, await typed.moveBack({ webRolledBack }))
  }

  if (action === 'epoch' && method === 'POST') {
    return json(200, await changeEpoch())
  }

  if (action === 'replay' && method === 'POST') {
    const input = LoggedCommand.safeParse(await body(request))
    if (!input.success) return json(400, { error: input.error.message })
    const minted = strings(input.data.minted)
    const { response, seq, rows, made } = await replay({
      lostEpoch: input.data.lostEpoch,
      commandId: input.data.commandId,
      name: input.data.name,
      actor: input.data.actor,
      at: new Date(input.data.at),
      body: JSON.parse(input.data.body) as unknown,
      minted,
      ...channelOf(input.data.channel, input.data.client),
    })
    return json(200, {
      status: response.status,
      refusal: 'body' in response && response.status !== 200 ? response.body.error : undefined,
      /* Nothing stored for a 204 means the command id was already applied here. */
      applied: rows > 0,
      seq: rows > 0 ? seq : null,
      rows,
      /* Equal for a command that was applied: a mismatch is refused (409) and stores nothing. */
      idsMade: made,
      idsLogged: minted.length,
    })
  }

  if (action === 'seed' && method === 'POST') {
    /* Preview and development data only: never where real people's rows are. */
    if (process.env.SEED_ALLOWED !== '1') {
      return json(403, { error: 'SEED_ALLOWED is not 1 on this deployment' })
    }
    const { result: people } = await read((_backend, db) => db.rows('players').length)
    if (people > 0) return json(409, { error: 'This store already has people: seed an empty one' })
    /* Its own entry, so the seed is in the function only behind this path. */
    const { createSeed } = await import('@repo/mocks/seed')
    const { personas } = await import('@repo/mocks/ids')
    const seed = createSeed(new Date())
    function fill<Name extends ResourceName>(
      put: (name: Name, row: (typeof seed)[Name][number]) => void,
      name: Name,
    ): number {
      for (const row of seed[name]) put(name, row)
      return seed[name].length
    }
    let rows = 0
    await operate((db) => {
      for (const name of resourceNames) {
        rows += fill((table, row) => {
          db.put(table, row)
        }, name)
      }
      return resourceNames
    })
    return json(200, {
      rows,
      playerId: personas.organizer,
      ...(await claimFor(personas.organizer)),
    })
  }

  if (action === 'export' && method === 'GET') {
    const part = url.searchParams.get('part') ?? 'meta'
    if (!isExportPart(part))
      return json(400, { error: 'part is meta, rows, commands, sessions or files' })
    return json(200, await exportPart(part, url.searchParams.get('after') ?? undefined))
  }

  if (action === 'file' && method === 'GET') {
    const file = await readFile(url.searchParams.get('id') ?? '')
    if (!file) return json(404, { error: 'No such file' })
    return new Response(file.bytes, {
      headers: { 'content-type': file.contentType, 'cache-control': 'no-store' },
    })
  }

  if (action === 'file' && method === 'POST') {
    const id = url.searchParams.get('id') ?? ''
    const name = url.searchParams.get('import') ?? ''
    const contentType = request.headers.get('content-type') ?? ''
    if (id === '' || name === '' || contentType === '')
      return json(400, { error: 'id, import and content-type are needed' })
    await importFile(name, id, contentType, await request.arrayBuffer())
    return json(200, { stored: 1 })
  }

  if (action === 'files/move' && method === 'POST') {
    /* Postgres's files to the file store, a page at a time (`files.ts`, `moveFiles`). */
    const { s3Place } = await import('./s3')
    const place = s3Place()
    if (!place) return json(409, { error: 'No file store is configured (FILES_S3_BUCKET)' })
    const { moveFiles } = await import('./files')
    return json(
      200,
      await moveFiles(place, {
        after: url.searchParams.get('after') ?? '',
        apply: url.searchParams.get('apply') === '1',
        prune: url.searchParams.get('prune') === '1',
      }),
    )
  }

  if (action === 'import' && method === 'POST') {
    const input = ImportBody.safeParse(await body(request))
    if (!input.success) return json(400, { error: input.error.message })
    return json(200, await importPart(input.data))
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
      id: newEntityId(),
      ...input.data,
      /* Nobody's until its claim link is opened by someone signed in: no Person behind it. */
      ageBand: 'adult',
    })
    await operate((db) => {
      db.put('players', player)
      return ['players']
    })
    return json(200, { playerId: player.id, ...(await claimFor(player.id)) })
  }

  if (action === 'links' && method === 'POST') {
    const input = LinkFor.safeParse(await body(request))
    if (!input.success) return json(400, { error: input.error.message })
    const { result: looked } = await read((_backend, db) => ({
      known: db.get('players', input.data.playerId),
      erased: idErased(db.rows('playerLinks'), input.data.playerId),
    }))
    const { known, erased } = looked
    if (!known) return json(404, { error: 'No such player' })
    /* An erased person's id is never anyone's again (`idErased`): the group offers the Player instead. */
    if (erased)
      return json(409, { error: "This id was an erased person's: offer the Player instead" })
    /* Nobody signs in as a minor, the operator's links included: checked again when used. */
    if (isMinorOn(known, Instant.parse(new Date().toISOString()))) {
      return json(403, { error: "A minor's profile cannot be claimed" })
    }
    const rebind = input.data.rebind === true
    if (!rebind && (await accountOfPlayer(input.data.playerId))) {
      /* Moving a player away from the account that has it is said out loud. */
      return json(409, { error: 'This player has an account: pass --rebind to move it' })
    }
    return json(200, {
      playerId: input.data.playerId,
      ...(await claimFor(input.data.playerId, rebind)),
    })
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
    if (error instanceof Behind) {
      note({ outcome: 'behind' })
      return json(503, { error: error.message, code: 'behind', missing: error.missing })
    }
    if (error instanceof Outdated) {
      note({ outcome: 'outdated' })
      return json(503, { error: error.message, code: 'outdated' })
    }
    if (error instanceof Importing) {
      note({ outcome: 'unavailable' })
      return json(503, { error: error.message, code: 'importing' })
    }
    if (error instanceof ReplayRefused) return json(409, { error: error.message, code: error.code })
    if (error instanceof ImportRefused) return json(409, { error: error.message })
    /* Written down by `observe`, with its stack. */
    note({ error })
    return json(500, { error: error instanceof Error ? error.message : 'Failed' })
  }
}

/** `/api/admin/**`, observed. Never throws. */
export function handleAdmin(request: Request): Promise<Response> {
  return observe(request, () => answerSafely(request))
}
