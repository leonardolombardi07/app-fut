import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  ErasureId,
  displayName,
  erasedCommandInput,
  forgottenCommandInput,
  erasureCommandId,
  namesUpload,
  soleOrganizerGroups,
  uploadUsers,
  type ErasedUpload,
  type ErasureRequest,
  type LinkOfferSummary,
} from '@repo/domain'
import {
  heldCalls,
  inCharge,
  linkOfferOf,
  visibleMembershipsOf,
  visibleRows,
  type Db,
} from '@repo/rules'
import { currentRequest, note } from './context'
import { recordEvent } from './events'
import { markObjectErased, s3Place } from './s3'
import { database, text, textOrNull, whole } from './sql'
import { erasuresWritable, execute, read } from './store'

/*
 * A person's request to be erased, as the API holds it (C27.14,
 * docs/design/notes/erasure.md; the owner's decision 65). Asking is the
 * account page's (`account.ts`, `/api/account/erasure`); cancelling is what
 * signing in does (`auth.ts`, the session hook), so it lives here, apart
 * from the page's routes.
 */

/**
 * Whether the app offers the request (`ERASURES=on` on a build that writes
 * shape 14, `erasuresWritable`; read per request). The
 * owner turns it on with the day-8 job (`erasures.yml`), never before: a
 * request the app takes must be carried out. Off, the page says to write to
 * the privacy contact, and asking is refused.
 */
export function erasuresOffered(): boolean {
  return erasuresWritable()
}

/** A group the person is the only organizer of: they hand it over or delete it first. */
export type AloneIn = { groupId: string; groupName: string }

/** What the erasure page shows, read in one go. */
export type ErasureFacts = {
  /** The request waiting, if one is. */
  waiting: ErasureRequest | null
  /** Every group they have a Player in, the command's `groupIds`. */
  groupIds: string[]
  alone: AloneIn[]
  /** What stays in each group, as a link offer shows it: its name for them, days and balance. */
  stays: LinkOfferSummary[]
}

export async function erasureFactsOf(personId: string): Promise<ErasureFacts> {
  const { result } = await read((_backend, db) => {
    const person = db.get('people', personId)
    const theirs = db.rows('players').filter((row) => row.personId === personId)
    const selves = new Set<string>([personId, ...theirs.map((row) => row.id)])
    const organizers = visibleMembershipsOf(db)
      .filter((membership) => inCharge(db, membership))
      .map((membership) => ({ groupId: membership.groupId, playerId: membership.playerId }))
    const live = new Set<string>(visibleRows(db, 'groups').map((group) => group.id))
    const now = new Date()
    return {
      waiting: person?.erasure ?? null,
      /* And every group whose pending invitation asks them: the request withdraws it. */
      groupIds: [
        ...new Set([
          ...theirs.flatMap((row) => (row.groupId === undefined ? [] : [row.groupId])),
          ...db
            .rows('groupInvitations')
            .filter(
              (row) =>
                row.status === 'pending' && (row.personId === personId || selves.has(row.playerId)),
            )
            .map((row) => row.groupId),
        ]),
      ],
      alone: soleOrganizerGroups(selves, organizers).map((groupId) => ({
        groupId,
        groupName: db.get('groups', groupId)?.name ?? '',
      })),
      stays: theirs
        .filter((row) => row.groupId !== undefined && live.has(row.groupId))
        .flatMap((row) => {
          const offer = linkOfferOf(db, now, row.id)
          /*
           * The name the group keeps once they are gone: its own record of
           * the Player, never what their Person calls them (that goes).
           */
          return offer === undefined ? [] : [{ ...offer, name: displayName(row) }]
        }),
    }
  })
  return result
}

/**
 * Signing in cancels a waiting request (decision 65 A): run as a session is
 * made, by any way of signing in. A failure fails the sign-in, never passes
 * quietly: a person who signed in must not be erased.
 */
export async function cancelWaitingErasure(userId: string): Promise<boolean> {
  try {
    return await cancelFor(userId)
  } catch (error) {
    if (error instanceof AccountErased) throw error
    /*
     * Kept beside the request (30 days, past any grace): no session was made,
     * so this record is what tells day 8 that the person tried to come back.
     * It refuses to erase anyone with one after their request.
     */
    await recordEvent({
      kind: 'account',
      requestId: currentRequest()?.requestId ?? null,
      traceId: currentRequest()?.traceId ?? null,
      actor: null,
      clientId: currentRequest()?.clientId ?? null,
      route: currentRequest()?.route ?? null,
      command: 'cancelErasure',
      commandId: null,
      status: 500,
      code: 'erasureCancelFailed',
      message: null,
      detail: { userId },
    })
    throw error
  }
}

async function cancelFor(userId: string): Promise<boolean> {
  const [account] = await database().query('SELECT person_id FROM auth_user WHERE id = $1', [
    userId,
  ])
  const personId = account === undefined ? null : textOrNull(account, 'person_id')
  if (personId === null || personId === '') return false
  const { result: held } = await read((_backend, db) => {
    if (db.get('people', personId) === undefined) return 'gone' as const
    const request = db.get('people', personId)?.erasure
    if (request === undefined) return null
    const groups = db
      .rows('players')
      .filter((row) => row.erasureHold === personId)
      .flatMap((row) => (row.groupId === undefined ? [] : [row.groupId]))
    /* And the groups of the invitations it withdrew: the cancel asks again there. */
    const asked = (request.invitations ?? []).flatMap(
      (id) => db.get('groupInvitations', id)?.groupId ?? [],
    )
    return { erasureId: request.id, groupIds: [...new Set([...groups, ...asked])] }
  })
  /* Erased, its account not yet deleted (a run cut before its last step): nobody signs in. */
  if (held === 'gone' && (await wasErased(personId))) throw new AccountErased()
  if (held === null || held === 'gone') return false
  const commandId = randomUUID()
  const answer = await execute(
    'cancelErasure',
    { commandId, input: { erasureId: ErasureId.parse(held.erasureId), groupIds: held.groupIds } },
    personId,
    null,
    commandId,
    { kind: 'web' },
  )
  if (answer.status !== 200 && answer.status !== 204) {
    throw new Error(`cancelErasure was refused (${String(answer.status)})`)
  }
  note({ actor: personId })
  const context = currentRequest()
  await recordEvent({
    kind: 'account',
    requestId: context?.requestId ?? null,
    traceId: context?.traceId ?? null,
    actor: personId,
    clientId: context?.clientId ?? null,
    route: context?.route ?? null,
    command: 'cancelErasure',
    commandId,
    status: 200,
    code: 'erasureCancelled',
    message: null,
    detail: undefined,
  })
  return true
}

async function wasErased(personId: string): Promise<boolean> {
  const found = await database().query(
    `SELECT 1 FROM store_commands WHERE name = 'erasePerson' AND actor = $1 LIMIT 1`,
    [personId],
  )
  return found.length > 0
}

/** Whether signing in just now cancelled their request: the page after it says so, once. */
export async function cancelledJustNow(personId: string): Promise<boolean> {
  const found = await database().query(
    `SELECT 1 FROM store_events
     WHERE code = 'erasureCancelled' AND actor = $1 AND at > now() - interval '10 minutes'
     LIMIT 1`,
    [personId],
  )
  return found.length > 0
}

/** The account is gone from the store (erased, its account not yet deleted): no session is made. */
export class AccountErased extends Error {
  constructor() {
    super('This account was erased')
    this.name = 'AccountErased'
  }
}

/*
 * Day 8 (C27.14 P3; erasure.md section 9 (b)): the daily job, `POST
 * /api/admin/erasures/run` from `erasures.yml`. Each request past its grace
 * is carried out by the store command `erasePerson` first, the one write that
 * changes what anyone reads; then the rest is finished from the command as
 * logged (the rows it removed, the log, the files, the sign-in rows, the
 * account last), so a run
 * cut anywhere is finished by the next, and so is an erasure a replay
 * applied again after a restore. Every step is safe to repeat.
 */

/** The steps after the command, in order: a run may stop after any one (`through`), as a cut would. */
export const erasureSteps = ['command', 'rows', 'log', 'files', 'sign-in', 'account'] as const
export type ErasureStep = (typeof erasureSteps)[number]

export type ErasureRun = {
  /** Requests carried out by this run. */
  erased: string[]
  /** Erasures whose account this run deleted: nothing of the person is left. */
  finished: string[]
  /** Requests past their grace left waiting, and why: someone must look. */
  held: { personId: string; reason: 'signedIn' | 'cancelFailed' }[]
  failed: { personId: string; step: ErasureStep; error: string }[]
  /** Players forgotten by their group (`forgetPlayer`) whose log and face this run finished. */
  forgotten: string[]
  forgetFailed: { playerId: string; error: string }[]
}

/**
 * Days an erasure is finished again on each run: a restore reaches back at
 * most 7 (Neon's history, a `pre-release` branch), and a photo tagged this
 * long ago was removed by the lifecycle rule well before.
 */
const retagDays = 40

/** Names in the log whose bodies may say who the person is (`erasedCommandInput`). */
const rewritten = [
  'updatePerson',
  'updatePlayer',
  'setPersonCode',
  'setContact',
  'postAvailability',
]

export async function runErasures(
  options: { through?: ErasureStep; now?: Date } = {},
): Promise<ErasureRun> {
  const now = options.now ?? new Date()
  const through = erasureSteps.indexOf(options.through ?? 'account')
  const run: ErasureRun = {
    erased: [],
    finished: [],
    held: [],
    failed: [],
    forgotten: [],
    forgetFailed: [],
  }
  for (const due of await dueRequests(now)) {
    try {
      const reason = await cameBack(due.personId, due.askedAt)
      if (reason !== undefined) {
        run.held.push({ personId: due.personId, reason })
        continue
      }
      if (await erase(due)) run.erased.push(due.personId)
    } catch (error) {
      run.failed.push({ personId: due.personId, step: 'command', error: describe(error) })
    }
  }
  if (through < 1) return run
  if (through >= erasureSteps.indexOf('files')) await finishForgets(run, now)
  for (const done of await loggedErasures()) await finishErased(done, now, through, run)
  return run
}

/**
 * The steps after the command for one erasure as logged, each safe to
 * repeat, up to `through` (an index in `erasureSteps`).
 */
async function finishErased(
  done: Logged,
  now: Date,
  through: number,
  run: ErasureRun,
): Promise<void> {
  let step: ErasureStep = 'rows'
  try {
    /*
     * Finished: no account, and past the days a restore could bring
     * anything back (a restore brings the account back too).
     */
    /*
     * By its person, or by the id the command logged: a store from before
     * the claim (an import, a restore) holds the account untied to them.
     */
    const account = (await accountOf(done.personId)) ?? (await accountById(done.accountId))
    /*
     * An account on the erased id that is not the one the command named is
     * someone else's (a claim that should have been refused): it is never
     * theirs to delete. The run stops before the sign-in step and says so.
     */
    const stranger = account !== undefined && account.id !== done.accountId ? account.id : undefined
    if (account === undefined && age(done, now) > retagDays) return
    await leftNothing(done.personId)
    await emptyRemovedRows(done.personId)
    if (through < 2) return
    step = 'log'
    await rewriteLog(done.personId)
    if (through < 3) return
    step = 'files'
    await dropFiles(done, now)
    if (through < 4) return
    step = 'sign-in'
    if (stranger !== undefined) throw new Error(`Another account holds this id: ${stranger}`)
    await dropSignIns(done.personId, account)
    if (through < 5) return
    step = 'account'
    if (account !== undefined) {
      await database().query('DELETE FROM auth_user WHERE id = $1', [account.id])
      run.finished.push(done.personId)
    }
  } catch (error) {
    run.failed.push({ personId: done.personId, step, error: describe(error) })
  }
}

/** Whole days since the erasure was logged. */
function age(done: { at: Date }, now: Date): number {
  return Math.floor((now.getTime() - done.at.getTime()) / (24 * 60 * 60 * 1000))
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

type Due = { personId: string; erasureId: string; askedAt: string }

async function dueRequests(now: Date): Promise<Due[]> {
  const { result } = await read((_backend, db) =>
    db
      .rows('people')
      .flatMap((person) =>
        person.erasure !== undefined && Date.parse(person.erasure.dueAt) <= now.getTime()
          ? [{ personId: person.id, erasureId: person.erasure.id, askedAt: person.erasure.askedAt }]
          : [],
      ),
  )
  return result
}

/**
 * Whether the person came back after asking: a session (the sign-in should
 * have cancelled the request), or a sign-in whose cancel failed. Either way
 * the request is not carried out until someone has looked.
 */
async function cameBack(
  personId: string,
  askedAt: string,
): Promise<'signedIn' | 'cancelFailed' | undefined> {
  const account = await accountOf(personId)
  if (account === undefined) return undefined
  const sessions = await database().query(
    'SELECT 1 FROM auth_session WHERE user_id = $1 AND created_at > $2 LIMIT 1',
    [account.id, askedAt],
  )
  if (sessions.length > 0) return 'signedIn'
  const failed = await database().query(
    `SELECT detail FROM store_events WHERE code = 'erasureCancelFailed' AND at > $1`,
    [askedAt],
  )
  const theirs = failed.some((row) => {
    const detail = textOrNull(row, 'detail')
    if (detail === null) return false
    const parsed = z.object({ userId: z.string() }).safeParse(JSON.parse(detail))
    return parsed.success && parsed.data.userId === account.id
  })
  return theirs ? 'cancelFailed' : undefined
}

/** Every group where something of theirs is, and their photos: what `erasePerson` names. */
async function erasureInput(
  personId: string,
): Promise<{ groupIds: string[]; photoIds: string[]; unusedUploads: ErasedUpload[] }> {
  const { result } = await read((_backend, db) => {
    const held = db.rows('players').filter((row) => row.erasureHold === personId)
    const selves = new Set<string>([personId, ...held.map((row) => row.id)])
    const groups = new Set<string>()
    for (const row of held) if (row.groupId !== undefined) groups.add(row.groupId)
    for (const vouch of db.rows('vouches'))
      if (selves.has(vouch.voucherId)) groups.add(vouch.groupId)
    for (const invitation of db.rows('groupInvitations')) {
      const theirs = invitation.personId === personId || selves.has(invitation.playerId)
      if (theirs && invitation.status === 'pending') groups.add(invitation.groupId)
    }
    for (const call of heldCalls(db, db.rows('openCalls'))) {
      const open = call.applications.some(
        (application) =>
          selves.has(application.playerId) &&
          (application.status === 'pending' || application.status === 'invited'),
      )
      if (open) groups.add(call.groupId)
    }
    for (const item of db.rows('media')) {
      if (item.players.some((id) => selves.has(id))) groups.add(item.groupId)
    }
    const photoIds = db
      .rows('photos')
      .filter((photo) => photo.personId === personId || photo.playerId === personId)
      .map((photo) => photo.id)
    const unusedUploads = unusedUploadsOf(db, selves).filter(
      (upload) => upload.kind !== 'photo' || !photoIds.includes(upload.id),
    )
    for (const upload of unusedUploads) {
      if (upload.kind === 'attachment') groups.add(upload.groupId)
      if (upload.kind === 'mediaFile' && upload.owner.kind === 'group')
        groups.add(upload.owner.groupId)
    }
    return { groupIds: [...groups].sort(), photoIds: photoIds.sort(), unusedUploads }
  })
  return result
}

/**
 * What these ids uploaded that no row uses, read whole: a face for a player
 * never added, a receipt no entry took, a picture nothing shows. What a row
 * still uses is the group's and stays (decision F).
 */
function unusedUploadsOf(db: Db, selves: ReadonlySet<string>): ErasedUpload[] {
  function unused(kind: ErasedUpload['kind'], id: string): boolean {
    return !uploadUsers[kind].some((resource) =>
      db.rows(resource).some((row) => namesUpload(row, id)),
    )
  }
  const found: ErasedUpload[] = []
  for (const photo of db.rows('photos')) {
    if (selves.has(photo.uploadedBy) && unused('photo', photo.id))
      found.push({ kind: 'photo', id: photo.id, playerId: photo.playerId })
  }
  for (const file of db.rows('attachments')) {
    if (selves.has(file.uploadedBy) && unused('attachment', file.id))
      found.push({ kind: 'attachment', id: file.id, groupId: file.groupId })
  }
  for (const file of db.rows('mediaFiles')) {
    if (selves.has(file.uploadedBy) && unused('mediaFile', file.id))
      found.push({ kind: 'mediaFile', id: file.id, owner: file.owner })
  }
  return found.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

async function erase(
  due: Due,
  early?: { reason: string },
  /** An account the list named, when the store holds it untied to them (an import). */
  listedAccountId?: string,
): Promise<boolean> {
  const erasureId = ErasureId.parse(due.erasureId)
  const commandId = erasureCommandId(erasureId)
  const account = (await accountOf(due.personId)) ?? (await accountById(listedAccountId))
  const input = {
    erasureId,
    ...(await erasureInput(due.personId)),
    ...(account === undefined ? {} : { accountId: account.id }),
    ...(early === undefined ? {} : { early: true as const, reason: early.reason }),
  }
  const answer = await execute('erasePerson', { commandId, input }, due.personId, null, commandId, {
    kind: 'operator',
  })
  if (answer.status !== 200 && answer.status !== 204) {
    const said = 'body' in answer && 'error' in answer.body ? answer.body.error.code : ''
    throw new Error(`erasePerson was refused (${String(answer.status)} ${said})`)
  }
  return true
}

/** An erasure as logged; `fileIds` are the uploads whose bytes go (their photos and unused uploads). */
type Logged = { personId: string; at: Date; fileIds: string[]; accountId?: string }

/** Every erasure the log holds: what the steps after the command are finished from. */
async function loggedErasures(): Promise<Logged[]> {
  const rows = await database().query(
    `SELECT actor, at, body FROM store_commands WHERE name = 'erasePerson' ORDER BY seq`,
  )
  const body = z.object({
    input: z.object({
      photoIds: z.array(z.string()),
      unusedUploads: z.array(z.object({ id: z.string() })).default([]),
      accountId: z.string().optional(),
    }),
  })
  return rows.flatMap((row) => {
    const actor = textOrNull(row, 'actor')
    const parsed = body.safeParse(JSON.parse(text(row, 'body')))
    const at = row.at instanceof Date ? row.at : new Date(text(row, 'at'))
    return actor === null || !parsed.success
      ? []
      : [
          {
            personId: actor,
            at,
            fileIds: [
              ...parsed.data.input.photoIds,
              ...parsed.data.input.unusedUploads.map((upload) => upload.id),
            ],
            ...(parsed.data.input.accountId === undefined
              ? {}
              : { accountId: parsed.data.input.accountId }),
          },
        ]
  })
}

/**
 * Read whole, past every scope: nothing that names the person as theirs
 * remains. A run that finds something stops before the account goes, and
 * says so: the command has a gap, and the account is what would let someone
 * look into it with the person.
 */
async function leftNothing(personId: string): Promise<void> {
  const { result } = await read((_backend, db) => {
    const left: string[] = []
    if (db.get('people', personId) !== undefined) left.push('people')
    if (db.rows('players').some((row) => row.personId === personId || row.erasureHold === personId))
      left.push('players')
    if (db.rows('photos').some((row) => row.personId === personId || row.playerId === personId))
      left.push('photos')
    if (db.rows('availabilities').some((row) => row.playerId === personId))
      left.push('availabilities')
    const selves = new Set<string>([personId])
    for (const line of db.rows('playerLinks')) {
      if (line.kind === 'unlinked' && line.erased === true && line.personId === personId)
        selves.add(line.playerId)
    }
    if (unusedUploadsOf(db, selves).length > 0) left.push('uploads')
    return left
  })
  if (result.length > 0) throw new Error(`Still theirs: ${result.join(', ')}`)
}

/**
 * The typed tables keep a removed row's body beside its `gone` mark (its keys
 * hold the foreign keys and the scope check), so the Person, their photos,
 * availabilities, vouches, applications kept as rows (C30.12) and uploads,
 * removed by the command or by them long before, still say what they said. Each keeps only its ids (`id`, every
 * `...Id`, a file's `owner`), which the generated columns read; a row anyone
 * reads is never touched.
 */
async function emptyRemovedRows(personId: string): Promise<void> {
  const held = await database().query(
    `SELECT DISTINCT data::jsonb->>'playerId' AS player FROM store_rows
     WHERE resource = 'playerLinks' AND NOT gone
       AND data::jsonb->>'personId' = $1 AND data::jsonb->>'erased' = 'true'`,
    [personId],
  )
  const selves = `{${[personId, ...held.map((row) => text(row, 'player'))].join(',')}}`
  const ids = `(SELECT COALESCE(jsonb_object_agg(k, v), '{}'::jsonb) FROM jsonb_each(body) AS e(k, v)
     WHERE k = 'id' OR k LIKE '%Id' OR k = 'owner')`
  /* Each table with what marks a row as theirs, and the value it is matched on. */
  const theirs: [string, string, string][] = [
    ['people', `key = $1`, personId],
    [
      'photos',
      `(body->>'playerId' = ANY($1::text[]) OR body->>'personId' = ANY($1::text[])
        OR body->>'uploadedBy' = ANY($1::text[]))`,
      selves,
    ],
    ['attachments', `body->>'uploadedBy' = ANY($1::text[])`, selves],
    ['media_files', `body->>'uploadedBy' = ANY($1::text[])`, selves],
    [
      'availabilities',
      `COALESCE(body->>'personId', body->>'playerId') = ANY($1::text[])`,
      selves,
    ],
    ['call_applications', `body->>'applicantId' = ANY($1::text[])`, selves],
    [
      'vouches',
      `(body->>'voucherId' = ANY($1::text[]) OR body->>'playerId' = ANY($1::text[]))`,
      selves,
    ],
  ]
  await database().transaction(async (tx) => {
    for (const [table, where, value] of theirs) {
      await tx.query(
        `UPDATE "${table}" SET body = ${ids} WHERE gone AND ${where} AND body <> ${ids}`,
        [value],
      )
    }
  })
}

/**
 * Their own commands in the log, without what they said about themselves
 * (`erasedCommandInput`). Its own transaction, touching only the log: the
 * one way through its guard (`app.rewrite`) also opens the money rows'.
 */
async function rewriteLog(personId: string): Promise<void> {
  await database().transaction(async (tx) => {
    const rows = await tx.query(
      `SELECT seq, name, body FROM store_commands WHERE actor = $1 AND name = ANY($2::text[])`,
      [personId, `{${rewritten.join(',')}}`],
    )
    const changes: { seq: number; body: string }[] = []
    for (const row of rows) {
      const was = text(row, 'body')
      const parsed = z
        .object({ commandId: z.string(), input: z.unknown() })
        .loose()
        .safeParse(JSON.parse(was))
      if (!parsed.success) continue
      const input = erasedCommandInput(text(row, 'name'), parsed.data.input)
      if (input === undefined) continue
      const body = JSON.stringify({ ...parsed.data, input })
      if (body !== was) changes.push({ seq: whole(row, 'seq'), body })
    }
    if (changes.length === 0) return
    await tx.query(`SET LOCAL app.rewrite = 'erasure'`)
    for (const change of changes) {
      await tx.query('UPDATE store_commands SET body = $1 WHERE seq = $2', [
        change.body,
        change.seq,
      ])
    }
  })
}

/**
 * Their photos' bytes: from Postgres at once; in S3, tagged for the owner's
 * lifecycle rule, which removes them and their old versions (the API holds
 * no right to delete there). Tagged again on later runs for a while, should
 * a restore have brought one back.
 */
async function dropFiles(done: { at: Date; fileIds: readonly string[] }, now: Date): Promise<void> {
  if (done.fileIds.length === 0) return
  await database().query('DELETE FROM store_files WHERE id = ANY($1::text[])', [
    `{${done.fileIds.join(',')}}`,
  ])
  const place = s3Place()
  if (place === undefined) return
  if (age(done, now) > retagDays) return
  const { objectKey } = await import('./files')
  for (const id of done.fileIds) await markObjectErased(place, objectKey(id))
}

type Account = { id: string; email: string }

async function accountById(id: string | undefined): Promise<Account | undefined> {
  if (id === undefined) return undefined
  const [row] = await database().query('SELECT id, email FROM auth_user WHERE id = $1', [id])
  return row === undefined ? undefined : { id: text(row, 'id'), email: text(row, 'email') }
}

async function accountOf(personId: string): Promise<Account | undefined> {
  const [row] = await database().query('SELECT id, email FROM auth_user WHERE person_id = $1', [
    personId,
  ])
  return row === undefined ? undefined : { id: text(row, 'id'), email: text(row, 'email') }
}

/**
 * What would let someone in as them, or held who they were: their claim
 * links, the old sign-in links, and any email sign-in waiting. The account
 * itself goes last, and its sessions, providers and grants with it.
 */
async function dropSignIns(personId: string, account: Account | undefined): Promise<void> {
  await database().query('DELETE FROM auth_claims WHERE player_id = $1 OR used_by = $2', [
    personId,
    account?.id ?? '',
  ])
  await database().query('DELETE FROM store_sessions WHERE player_id = $1', [personId])
  if (account === undefined) return
  /* An email link names its address inside its value: matched exactly before it goes. */
  const waiting = await database().query(
    `SELECT id, value FROM auth_verification WHERE strpos(value, $1) > 0`,
    [account.email],
  )
  const theirs = waiting.flatMap((row) => {
    const value = text(row, 'value')
    const parsed = z.object({ email: z.string() }).safeParse(safeJson(value))
    return parsed.success && parsed.data.email.toLowerCase() === account.email.toLowerCase()
      ? [text(row, 'id')]
      : []
  })
  if (theirs.length === 0) return
  await database().query('DELETE FROM auth_verification WHERE id = ANY($1::text[])', [
    `{${theirs.join(',')}}`,
  ])
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

/*
 * A Player forgotten by its group (`forgetPlayer`, decision D): the command
 * took the row's names and its photos' rows. What is left is finished here,
 * by the same daily run and as safe to repeat: the log's commands that
 * named who they were (`forgottenCommandInput`) and the face's bytes.
 */

type Forgotten = { playerId: string; at: Date }

async function loggedForgets(): Promise<Forgotten[]> {
  const rows = await database().query(
    `SELECT at, body FROM store_commands WHERE name = 'forgetPlayer' ORDER BY seq`,
  )
  const body = z.object({ input: z.object({ playerId: z.string() }) })
  return rows.flatMap((row) => {
    const parsed = body.safeParse(JSON.parse(text(row, 'body')))
    const at = row.at instanceof Date ? row.at : new Date(text(row, 'at'))
    return parsed.success ? [{ playerId: parsed.data.input.playerId, at }] : []
  })
}

async function finishForgets(run: ErasureRun, now: Date): Promise<void> {
  for (const forgotten of await loggedForgets()) {
    /* Past the days a restore could bring anything back: done for good. */
    if (age(forgotten, now) > retagDays) continue
    try {
      /* Its tombstone too: joined into another Player since, it was still forgotten. */
      const [row] = await database().query(
        `SELECT body->>'forgotten' AS number FROM players WHERE key = $1`,
        [forgotten.playerId],
      )
      const label = row === undefined ? null : textOrNull(row, 'number')
      /* Not forgotten in the store (a restore from before the command): the replay forgets it first. */
      if (label === null) continue
      const number = Number(label)
      /* The Players joined into it were the same person: their old names go too. */
      const joined = await database().query(
        `SELECT DISTINCT body->>'merged' AS merged FROM player_links
         WHERE player_id = $1 AND body->>'kind' = 'joined'`,
        [forgotten.playerId],
      )
      const merged = joined.map((line) => text(line, 'merged'))
      for (const id of [forgotten.playerId, ...merged]) await forgetInLog(id, number)
      if (merged.length > 0) {
        const ids = `(SELECT COALESCE(jsonb_object_agg(k, v), '{}'::jsonb) FROM jsonb_each(body) AS e(k, v)
           WHERE k = 'id' OR k LIKE '%Id')`
        await database().query(
          `UPDATE players SET body = ${ids} WHERE gone AND key = ANY($1::text[]) AND body <> ${ids}`,
          [`{${merged.join(',')}}`],
        )
      }
      const photos = await database().query(
        `SELECT key FROM photos WHERE gone AND player_id = ANY($1::text[])`,
        [`{${[forgotten.playerId, ...merged].join(',')}}`],
      )
      await dropFiles({ at: forgotten.at, fileIds: photos.map((photo) => text(photo, 'key')) }, now)
      run.forgotten.push(forgotten.playerId)
    } catch (error) {
      run.forgetFailed.push({ playerId: forgotten.playerId, error: describe(error) })
    }
  }
}

/** The commands that added or edited the Player, saying only its label. */
async function forgetInLog(playerId: string, number: number): Promise<void> {
  await database().transaction(async (tx) => {
    const rows = await tx.query(
      `SELECT seq, name, body FROM store_commands
       WHERE name IN ('addPlayers', 'updatePlayer') AND strpos(body, $1) > 0`,
      [playerId],
    )
    const changes: { seq: number; body: string }[] = []
    for (const row of rows) {
      const was = text(row, 'body')
      const parsed = z
        .object({ commandId: z.string(), input: z.unknown() })
        .loose()
        .safeParse(JSON.parse(was))
      if (!parsed.success) continue
      const input = forgottenCommandInput(text(row, 'name'), parsed.data.input, playerId, number)
      if (input === undefined) continue
      const body = JSON.stringify({ ...parsed.data, input })
      if (body !== was) changes.push({ seq: whole(row, 'seq'), body })
    }
    if (changes.length === 0) return
    await tx.query(`SET LOCAL app.rewrite = 'forget'`)
    for (const change of changes) {
      await tx.query('UPDATE store_commands SET body = $1 WHERE seq = $2', [
        change.body,
        change.seq,
      ])
    }
  })
}

/*
 * The operator's door (C27.14 P5, `backend.mjs erasures`, `erase`, `forget`,
 * `organizer`; the procedures are in docs/operations.md, "Erasures"). Each
 * acts as the person concerned, on the operator's channel, and the commands
 * keep the operator's reason in the log.
 */

/** What is waiting, done or being finished: ids and times only, never a name or an email. */
export async function erasuresList(now = new Date()): Promise<{
  waiting: { personId: string; askedAt: string; dueAt: string }[]
  erased: { personId: string; at: string; accountLeft: boolean }[]
  forgotten: { playerId: string; at: string }[]
}> {
  const { result: waiting } = await read((_backend, db) =>
    db
      .rows('people')
      .flatMap((person) =>
        person.erasure === undefined
          ? []
          : [{ personId: person.id, askedAt: person.erasure.askedAt, dueAt: person.erasure.dueAt }],
      ),
  )
  const erased = []
  for (const done of await loggedErasures()) {
    if (age(done, now) > retagDays) continue
    erased.push({
      personId: done.personId,
      at: done.at.toISOString(),
      accountLeft: (await accountOf(done.personId)) !== undefined,
    })
  }
  const forgotten = (await loggedForgets())
    .filter((done) => age(done, now) <= retagDays)
    .map((done) => ({ playerId: done.playerId, at: done.at.toISOString() }))
  return { waiting, erased, forgotten }
}

export type OperatorAnswer =
  | { done: true; run?: ErasureRun }
  | { done: false; reason: string; groups?: readonly AloneIn[]; run?: ErasureRun }

/**
 * Erases a person now, with no grace: a guardian's request, or one by email
 * that the person confirmed (docs/operations.md). Their sessions end first,
 * then the request and the erasure are commands, and the steps after it run
 * at once. Refused while erasures are shut, and while they are the only
 * organizer of a group, unless `leaveGroups`: the person would not hand it
 * over, and it stays with no organizer until a member takes it over
 * (decision C).
 */
export async function eraseNow(
  personId: string,
  reason: string,
  leaveGroups: boolean,
  endSessions: (userId: string) => Promise<unknown>,
  /** An erasure applied again (an import): the original request's id (the same command id) and account. */
  again?: { erasureId: string; accountId?: string | undefined },
): Promise<OperatorAnswer> {
  if (!erasuresWritable()) return { done: false, reason: 'Erasures are not open on this server' }
  const run: ErasureRun = {
    erased: [],
    finished: [],
    held: [],
    failed: [],
    forgotten: [],
    forgetFailed: [],
  }
  /* Erased already (a run cut after the command): only the steps after it are left. */
  const logged = (await loggedErasures()).find((done) => done.personId === personId)
  if (logged !== undefined) return await finishedNow(logged, run)
  const facts = await erasureFactsOf(personId)
  if (facts.alone.length > 0 && !leaveGroups) {
    return { done: false, reason: 'The only organizer of a group', groups: facts.alone }
  }
  const orphaning = facts.alone.map((group) => group.groupId)
  const account = await accountOf(personId)
  if (account !== undefined) await endSessions(account.id)
  const waitingId = facts.waiting?.id ?? again?.erasureId ?? randomUUID()
  if (facts.waiting === null) {
    const commandId = randomUUID()
    const asked = await execute(
      'requestErasure',
      {
        commandId,
        input: {
          erasureId: waitingId,
          groupIds: facts.groupIds,
          ...(orphaning.length === 0 ? {} : { orphaning }),
        },
      },
      personId,
      null,
      commandId,
      { kind: 'operator' },
    )
    if (asked.status !== 200 && asked.status !== 204) {
      return { done: false, reason: `requestErasure was refused (${String(asked.status)})` }
    }
  }
  const askedAt = facts.waiting?.askedAt ?? new Date().toISOString()
  try {
    await erase({ personId, erasureId: waitingId, askedAt }, { reason }, again?.accountId)
  } catch (error) {
    return { done: false, reason: describe(error) }
  }
  run.erased.push(personId)
  const done = (await loggedErasures()).find((row) => row.personId === personId)
  if (done === undefined) return { done: false, reason: 'The erasure is not in the log', run }
  return await finishedNow(done, run)
}

/** The steps after the command for one erasure, at once, answering whether each held. */
async function finishedNow(done: Logged, run: ErasureRun): Promise<OperatorAnswer> {
  await finishErased(done, new Date(), erasureSteps.indexOf('account'), run)
  return run.failed.length === 0
    ? { done: true, run }
    : { done: false, reason: 'A step failed', run }
}

/** Runs a command as someone on the operator's channel, answering whether it was done and why not. */
async function asOperator(
  name: 'forgetPlayer' | 'restoreOrganizer',
  input: Record<string, unknown>,
  actor: string,
): Promise<OperatorAnswer> {
  const commandId = randomUUID()
  const answer = await execute(name, { commandId, input }, actor, null, commandId, {
    kind: 'operator',
  })
  if (answer.status === 200 || answer.status === 204) return { done: true }
  const said = 'body' in answer && 'error' in answer.body ? answer.body.error.message : ''
  return { done: false, reason: `${name} was refused (${String(answer.status)} ${said})` }
}

/**
 * Forgets a guest for their family, as an organizer of the group who agreed
 * (`as`, a person): where the group has none, `organizer` first.
 */
export async function forgetAs(
  playerId: string,
  as: string,
  reason: string,
): Promise<OperatorAnswer> {
  const { result: groupId } = await read((_backend, db) => db.get('players', playerId)?.groupId)
  if (groupId === undefined) return { done: false, reason: 'No such player' }
  return await asOperator('forgetPlayer', { groupId, playerId, reason }, as)
}

/**
 * Gives a group an organizer: the person linked to `playerId`, a member of
 * that group who agreed by the contact.
 */
export async function organizerFor(
  groupId: string,
  playerId: string,
  reason: string,
): Promise<OperatorAnswer> {
  const { result: personId } = await read((_backend, db) => {
    const player = db.get('players', playerId)
    return player?.groupId === groupId ? player.personId : undefined
  })
  if (personId === undefined) {
    return { done: false, reason: 'Not a Player of this group linked to a person' }
  }
  return await asOperator('restoreOrganizer', { groupId, reason }, personId)
}

/**
 * One erasure or forget as an export's companion file lists it
 * (`backend.mjs export`), taken from the command log: ids and times only.
 */
export const ListedErasure = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('erased'),
    personId: z.string(),
    erasureId: z.string(),
    accountId: z.string().optional(),
    at: z.string(),
  }),
  z.object({
    kind: z.literal('forgotten'),
    playerId: z.string(),
    groupId: z.string(),
    by: z.string(),
    at: z.string(),
  }),
])
export type ListedErasure = z.infer<typeof ListedErasure>

export type Reapplied = {
  /** Applied again: the imported file was from before it. */
  applied: string[]
  /** Already in the imported file. */
  already: string[]
  /** Nothing of them in the imported file. */
  absent: string[]
  failed: { id: string; reason: string }[]
}

/**
 * After an import (C27.14 P6): every erasure and forget on a later export's
 * list is applied again, each one safe to repeat, so a file from before it
 * never brings the person back. An erasure runs as the operator's, with no
 * grace and even for an only organizer (the person asked already); a forget
 * as the organizer who did it, and fails for the operator to see if they no
 * longer organize the group in that file (then `organizer`, and `forget`).
 */
export async function reapplyErasures(
  listed: readonly ListedErasure[],
  endSessions: (userId: string) => Promise<unknown>,
): Promise<Reapplied | { done: false; reason: string }> {
  if (!erasuresWritable()) return { done: false, reason: 'Erasures are not open on this server' }
  const result: Reapplied = { applied: [], already: [], absent: [], failed: [] }
  const logged = new Set((await loggedErasures()).map((done) => done.personId))
  for (const entry of listed) {
    if (entry.kind === 'erased') {
      const id = entry.personId
      const { result: present } = await read((_backend, db) => db.get('people', id) !== undefined)
      if (!present && !logged.has(id)) {
        /*
         * Their account may be in the file without them (signed in, then
         * claimed and erased after it): it goes, with what lets anyone in as it.
         */
        const account = await accountById(entry.accountId)
        if (account === undefined) {
          result.absent.push(id)
          continue
        }
        await dropSignIns(id, account)
        await database().query('DELETE FROM auth_user WHERE id = $1', [account.id])
        result.applied.push(id)
        continue
      }
      const answer = await eraseNow(
        id,
        `applied again after an import from before ${entry.at}`,
        true,
        endSessions,
        { erasureId: entry.erasureId, accountId: entry.accountId },
      )
      if (!answer.done) result.failed.push({ id, reason: answer.reason })
      else (logged.has(id) ? result.already : result.applied).push(id)
      continue
    }
    const id = entry.playerId
    const { result: player } = await read((_backend, db) => db.get('players', id))
    if (player === undefined) {
      result.absent.push(id)
      continue
    }
    if (player.forgotten !== undefined) {
      result.already.push(id)
      continue
    }
    const answer = await asOperator(
      'forgetPlayer',
      {
        groupId: entry.groupId,
        playerId: id,
        reason: `applied again after an import from before ${entry.at}`,
      },
      entry.by,
    )
    if (answer.done) result.applied.push(id)
    else result.failed.push({ id, reason: answer.reason })
  }
  /* The steps after each command (the log's names, the photos' files) are the daily run's. */
  return result
}
