import {
  applicationKey,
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
 * Store `call` as its stored row keeps its applications: an array call (or a
 * new one) as it is; a row call as its own row without the array, and one
 * row per application, each written only when it changed and removed when
 * it left the array.
 */
export function storeCall(db: Db, call: OpenCall): void {
  const stored = db.get('openCalls', call.id)
  if (stored === undefined || !keepsApplicationRows(stored)) {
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
 * Written with the learn release and run by none (`upgrades.ts` in apps/api
 * says why): this release only reads rows. Run twice, the second finds no
 * array. Returns the resources it touched, as an upgrade does.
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
