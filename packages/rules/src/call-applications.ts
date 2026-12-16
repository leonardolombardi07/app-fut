import {
  applicationKey,
  idErased,
  PlayerId,
  applicationRowsOf,
  keepsApplicationRows,
  withApplications,
  withoutApplications,
  type CallApplication,
  type OpenCall,
  type StoredCall,
} from '@repo/domain'
import { type Db } from './db'

/*
 * A call's applications, however the call keeps them (C30.12,
 * `call-application.ts` in @repo/domain): what the call commands and the
 * whole-store answers read and write. A call that stores its array keeps it;
 * one that keeps its applications as rows has one row per person, written
 * and removed alone. Which mode a call is in is the stored call's own: a
 * build that reads both writes each call the way it is, so a call is never
 * split between an array and rows. Every write of a call goes through
 * `storeCall`, so a handler holding a folded call never stores an array on a
 * call that keeps rows.
 */

/** The application rows of one call. */
function rowsOf(db: Db, callId: string): CallApplication[] {
  return db.rows('callApplications').filter((row) => row.callId === callId)
}

/** A call with its applications in its array. */
export function heldCall(db: Db, call: StoredCall): OpenCall {
  return withApplications(call, keepsApplicationRows(call) ? rowsOf(db, call.id) : [])
}

/** One call by id, with its applications in its array. */
export function heldCallById(db: Db, id: string): OpenCall | undefined {
  const stored = db.get('openCalls', id)
  return stored === undefined ? undefined : heldCall(db, stored)
}

/** Every call of `stored`, with its applications in its array, the rows read once. */
export function heldCalls(db: Db, stored: readonly StoredCall[]): OpenCall[] {
  if (!stored.some(keepsApplicationRows)) return stored.map((call) => withApplications(call, []))
  const rows = db.rows('callApplications')
  return stored.map((call) => withApplications(call, keepsApplicationRows(call) ? rows : []))
}

/** Same JSON, so a write that changes nothing about a row does not write it. */
function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/**
 * Store `call` as its stored row keeps its applications: an array call as it
 * is; a row call (and a new one, from row shape 17) as its own row without
 * the array, and one row per application, each written only when it changed
 * and removed when it left the array.
 */
export function storeCall(db: Db, call: OpenCall): void {
  const stored = db.get('openCalls', call.id)
  if (stored !== undefined && !keepsApplicationRows(stored)) {
    db.put('openCalls', call)
    return
  }
  const own = withoutApplications(call)
  if (!same(own, stored)) db.put('openCalls', own)
  const before = new Map(rowsOf(db, call.id).map((row) => [applicationKey(row), row]))
  for (const row of applicationRowsOf(call)) {
    const key = applicationKey(row)
    const held = before.get(key)
    before.delete(key)
    if (held === undefined || !same(held, row)) db.put('callApplications', row)
  }
  for (const key of before.keys()) db.remove('callApplications', key)
}

/**
 * The row upgrade of the release that raises `rowShape.writes` to 17
 * (C30.12): every call that stores its applications in its array moves them
 * to rows and stores no array, so it keeps them as rows from then on.
 * Run by the write release (`20261218_application_rows`), just after
 * `applicantsToPeople`. Run twice, the second finds no array. Returns the resources it touched, as an upgrade does.
 */
export function applicationsToRows(db: Db): ('openCalls' | 'callApplications')[] {
  /*
   * An application row's key ends with its applicant (`applicationKey`), so
   * an applicant id with a colon cannot be one. Found before anything is
   * written, the upgrade stops and, being one transaction, leaves the store
   * as it was.
   */
  const colons = db
    .rows('openCalls')
    .flatMap((call) =>
      (call.applications ?? []).map((held) => ({ call: call.id, person: held.playerId })),
    )
    .filter((held) => held.person.includes(':'))
  if (colons.length > 0) {
    throw new Error(
      `Applications to rows: applicant ids with a colon cannot key an application row, writing nothing: ${colons.map((held) => `${held.call} ${held.person}`).join('; ')}`,
    )
  }
  /* Nor can one person stand twice on a call: one row would hide the other. */
  const twice = db.rows('openCalls').flatMap((call) => {
    const people = (call.applications ?? []).map((held) => held.playerId)
    return people
      .filter((person, index) => people.indexOf(person) !== index)
      .map((person) => `${call.id} ${person}`)
  })
  if (twice.length > 0) {
    throw new Error(
      `Applications to rows: a person on a call twice cannot be one row, writing nothing: ${twice.join('; ')}`,
    )
  }
  const touched = new Set<'openCalls' | 'callApplications'>()
  for (const call of db.rows('openCalls')) {
    if (call.applications === undefined) continue
    for (const row of applicationRowsOf(withApplications(call, []))) {
      db.put('callApplications', row)
      touched.add('callApplications')
    }
    db.put('openCalls', withoutApplications(call))
    touched.add('openCalls')
  }
  return [...touched]
}

/**
 * Who an applicant id stands for (C30.15): a Player with someone behind it is
 * that Person, since a call is answered by a person; a Person, or a guest's
 * Player with nobody behind it, is itself. Older builds and invitations name
 * a Player where the call now names its Person.
 */
export function applicantOf(db: Db, id: string): string {
  return db.get('players', id)?.personId ?? id
}

/** Whether two applicant ids are one applicant, whichever of a person's ids each is. */
export function sameApplicant(db: Db, a: string, b: string): boolean {
  return a === b || applicantOf(db, a) === applicantOf(db, b)
}

/** `call` with each applicant id passed through `to`. */
function renamedApplicants(call: OpenCall, to: (id: PlayerId) => PlayerId): OpenCall {
  if (call.kind === 'competitionEntry') {
    return {
      ...call,
      applications: call.applications.map((held) => ({ ...held, playerId: to(held.playerId) })),
    }
  }
  return {
    ...call,
    applications: call.applications.map((held) => ({ ...held, playerId: to(held.playerId) })),
  }
}

/** What the mapping does with one id that stands for a person (C30.15): an applicant's, a post's. */
export type Mapped = { kind: 'keep' } | { kind: 'map'; to: string } | { kind: 'unknown' }

/**
 * A Person stays; a Player with someone behind it becomes that Person; a
 * guest's Player with nobody behind it stays, as does an erased person's id
 * (their row is gone and their open applications were withdrawn with it):
 * one in `erased`, or named by a line of the log of links that ended for
 * good. Any other id names nobody.
 */
export function mapped(db: Db, erased: ReadonlySet<string>, id: string): Mapped {
  if (db.get('people', id) !== undefined) return { kind: 'keep' }
  const player = db.get('players', id)
  if (player?.personId !== undefined) {
    return player.personId === id ? { kind: 'keep' } : { kind: 'map', to: player.personId }
  }
  if (erased.has(id) || idErased(db.rows('playerLinks'), id)) return { kind: 'keep' }
  if (player !== undefined) return { kind: 'keep' }
  return { kind: 'unknown' }
}

/**
 * The row upgrade that makes every applicant a Person where there is one
 * (C30.15): a Player invited by an older build, or named by its Player id,
 * is stored as the Person behind it, so a call names whoever answers it. It
 * runs just before `applicationsToRows`, in the release that raises
 * `rowShape.writes` to 17, so no row ever keys a Player id that stands for a
 * Person. Listed as `20261218_applicants_to_people`.
 *
 * `erased` is every Person erased so far, as the API's log of `erasePerson`
 * commands names them: someone erased with no Player in any group leaves no
 * line of links, and the store keeps no row of theirs.
 *
 * It stops before it writes, naming the call and the id, on an applicant
 * that is neither a Person, a Player nor an erased person, and on two
 * applicants of one call who would become one Person. Run twice, the second
 * finds nothing to map. Reads calls of either mode.
 */
export function applicantsToPeople(
  db: Db,
  erased: ReadonlySet<string>,
): ('openCalls' | 'callApplications')[] {
  const calls = heldCalls(db, db.rows('openCalls'))
  const unknown: string[] = []
  const twice: string[] = []
  for (const call of calls) {
    const seen = new Map<string, string>()
    for (const held of call.applications) {
      const next = mapped(db, erased, held.playerId)
      if (next.kind === 'unknown') unknown.push(`${call.id} ${held.playerId}`)
      const person = next.kind === 'map' ? next.to : held.playerId
      const other = seen.get(person)
      if (other === undefined) seen.set(person, held.playerId)
      else twice.push(`${call.id} ${other} ${held.playerId} -> ${person}`)
    }
  }
  if (unknown.length > 0) {
    throw new Error(
      `Applicants to people: applicants who are neither a Person nor a Player, writing nothing: ${unknown.join('; ')}`,
    )
  }
  if (twice.length > 0) {
    throw new Error(
      `Applicants to people: two applicants of one call are one Person, writing nothing: ${twice.join('; ')}`,
    )
  }
  const touched = new Set<'openCalls' | 'callApplications'>()
  function to(id: PlayerId): PlayerId {
    const next = mapped(db, erased, id)
    return next.kind === 'map' ? PlayerId.parse(next.to) : id
  }
  for (const call of calls) {
    const changed = call.applications.some((held) => to(held.playerId) !== held.playerId)
    if (!changed) continue
    const stored = db.get('openCalls', call.id)
    if (stored !== undefined && keepsApplicationRows(stored)) {
      /* A row's key ends with its applicant: the old row goes, the new one is written. */
      for (const row of rowsOf(db, call.id)) {
        if (mapped(db, erased, row.applicantId).kind === 'map')
          db.remove('callApplications', applicationKey(row))
      }
      touched.add('callApplications')
    } else {
      touched.add('openCalls')
    }
    storeCall(db, renamedApplicants(call, to))
  }
  return [...touched]
}
