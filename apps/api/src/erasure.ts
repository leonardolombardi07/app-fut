import { randomUUID } from 'node:crypto'
import {
  ErasureId,
  soleOrganizerGroups,
  type ErasureRequest,
  type LinkOfferSummary,
} from '@repo/domain'
import { linkOfferOf, visibleMembershipsOf, visibleRows } from '@repo/mocks'
import { currentRequest, note } from './context'
import { recordEvent } from './events'
import { database, textOrNull } from './sql'
import { execute, read } from './store'

/*
 * A person's request to be erased, as the API holds it (C27.14,
 * docs/design/notes/erasure.md; the owner's decision 65). Asking is the
 * account page's (`account.ts`, `/api/account/erasure`); cancelling is what
 * signing in does (`auth.ts`, the session hook), so it lives here, apart
 * from the page's routes.
 */

/**
 * Whether the app offers the request (`ERASURES=on`, read per request). The
 * owner turns it on with the day-8 job (`erasures.yml`), never before: a
 * request the app takes must be carried out. Off, the page says to write to
 * the privacy contact, and asking is refused.
 */
export function erasuresOffered(): boolean {
  return process.env.ERASURES === 'on'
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
      .filter((membership) => membership.role === 'admin')
      .map((membership) => ({ groupId: membership.groupId, playerId: membership.playerId }))
    const live = new Set<string>(visibleRows(db, 'groups').map((group) => group.id))
    const now = new Date()
    return {
      waiting: person?.erasure ?? null,
      groupIds: [
        ...new Set(theirs.flatMap((row) => (row.groupId === undefined ? [] : [row.groupId]))),
      ],
      alone: soleOrganizerGroups(selves, organizers).map((groupId) => ({
        groupId,
        groupName: db.get('groups', groupId)?.name ?? '',
      })),
      stays: theirs
        .filter((row) => row.groupId !== undefined && live.has(row.groupId))
        .flatMap((row) => linkOfferOf(db, now, row.id) ?? []),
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
    const request = db.get('people', personId)?.erasure
    if (request === undefined) return null
    const groups = db
      .rows('players')
      .filter((row) => row.erasureHold === personId)
      .flatMap((row) => (row.groupId === undefined ? [] : [row.groupId]))
    return { erasureId: request.id, groupIds: [...new Set(groups)] }
  })
  if (held === null) return false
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
