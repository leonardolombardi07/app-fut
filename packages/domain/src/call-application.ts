import { z } from 'zod'
import { PlayerApplication, TeamApplication, type OpenCall, type StoredCall } from './community'
import { GroupId, OpenCallId, PersonId, PlayerId } from './ids'

/*
 * An open call's applications as rows of their own (C30.12): one row per
 * person on the call, apart from the call. A call is in one of two modes,
 * read from the call alone: one that stores its `applications` array keeps
 * them there, as every call did before shape 17; one that stores none keeps
 * them as rows. Readers fold the rows of a row call into its array
 * (`withApplications`), so everything that reads a call reads the one shape
 * it always read, and the wire still carries the array. No read rule hands
 * an application row to anyone: a reader learns of it through its call.
 *
 * The row names its applicant `applicantId`: the Person who answers the
 * call, or, for a guest with no account who answers as a Player of the group,
 * that Player. The array and the command inputs still say `playerId` until
 * C30.15 renames them.
 */

/** An applicant of an application row: never a `:`, so its key splits back into its call and applicant. */
/**
 * Who answers a call: a Person, or, for a guest with no account, the Player
 * of the group they answer as (C30.15).
 */
export const ApplicantId = z.union([PersonId, PlayerId])
export type ApplicantId = z.infer<typeof ApplicantId>

const Applicant = ApplicantId.refine((id) => !id.includes(':'), 'An applicant id has no colon')

/** The call's group rides on the row: its scope, its group's hiding and its subject, with no parent read. */
const applicationBase = { callId: OpenCallId, groupId: GroupId, applicantId: Applicant }

export const CallApplication = z.discriminatedUnion('kind', [
  /** Someone on a call for a player: a pelada day's or a championship team's. */
  z.object({
    ...applicationBase,
    kind: z.literal('player'),
    ...PlayerApplication.omit({ playerId: true }).shape,
  }),
  /** A captain entering a team into a championship. */
  z.object({
    ...applicationBase,
    kind: z.literal('team'),
    ...TeamApplication.omit({ playerId: true }).shape,
  }),
])
export type CallApplication = z.infer<typeof CallApplication>

/** An application row's key: one per person and call, so answering again replaces it. */
export function applicationKey(row: { callId: string; applicantId: string }): string {
  return `${row.callId}:${row.applicantId}`
}

/** The call an application row's key names (an applicant id has no colon). */
export function callOfApplicationKey(key: string): string {
  return key.slice(0, key.lastIndexOf(':'))
}

/** Whether a call keeps its applications as rows: it stores no array of them. */
export function keepsApplicationRows(call: StoredCall): boolean {
  return call.applications === undefined
}

/**
 * Applications in a stable order: when each was made, then by person. An
 * array call keeps the order its answers came in, which is the same order
 * wherever two did not come in the same instant.
 */
function ordered<Row extends { at: string; applicantId: string }>(rows: readonly Row[]): Row[] {
  return [...rows].sort((a, b) =>
    a.at !== b.at ? (a.at < b.at ? -1 : 1) : a.applicantId < b.applicantId ? -1 : 1,
  )
}

/**
 * A call with its applications in its array, from its rows when it keeps
 * them as rows; a call that stores its array is returned with it (its rows,
 * if any were ever written, are not its applications).
 */
export function withApplications(call: StoredCall, rows: readonly CallApplication[]): OpenCall {
  if (call.kind === 'competitionEntry') {
    if (call.applications !== undefined) return { ...call, applications: call.applications }
    return {
      ...call,
      applications: ordered(
        rows.flatMap((row) => (row.kind === 'team' && row.callId === call.id ? [row] : [])),
      ).map(({ applicantId, teamName, status, at }) => ({
        playerId: PlayerId.parse(applicantId),
        teamName,
        status,
        at,
      })),
    }
  }
  if (call.applications !== undefined) return { ...call, applications: call.applications }
  return {
    ...call,
    applications: ordered(
      rows.flatMap((row) => (row.kind === 'player' && row.callId === call.id ? [row] : [])),
    ).map(({ applicantId, status, at, invitedBy, asks }) => ({
      playerId: PlayerId.parse(applicantId),
      status,
      at,
      ...(invitedBy === undefined ? {} : { invitedBy }),
      ...(asks === undefined ? {} : { asks }),
    })),
  }
}

/**
 * The rows a call held as `call` keeps, one per entry of its array: what a
 * write of a row call stores in place of the array (`storeCall` in
 * @repo/rules), and what the upgrade moves an array call to.
 */
export function applicationRowsOf(call: OpenCall): CallApplication[] {
  const base = { callId: call.id, groupId: call.groupId }
  if (call.kind === 'competitionEntry') {
    return call.applications.map(({ playerId, teamName, status, at }) => ({
      ...base,
      kind: 'team' as const,
      applicantId: PersonId.parse(playerId),
      teamName,
      status,
      at,
    }))
  }
  return call.applications.map(({ playerId, status, at, invitedBy, asks }) => ({
    ...base,
    kind: 'player' as const,
    applicantId: PersonId.parse(playerId),
    status,
    at,
    ...(invitedBy === undefined ? {} : { invitedBy }),
    ...(asks === undefined ? {} : { asks }),
  }))
}

/** A call as stored, without its array: what a row call's own row holds. */
export function withoutApplications(call: OpenCall | StoredCall): StoredCall {
  const stored: StoredCall = { ...call }
  delete stored.applications
  return stored
}

/** Rows of `resource` with applications folded in, where they are calls; other resources as they are. */
export function foldCallRows(
  resource: string,
  rows: readonly unknown[],
  applications: readonly CallApplication[],
): unknown[] {
  if (resource !== 'openCalls') return [...rows]
  return (rows as StoredCall[]).map((call) => withApplications(call, applications))
}
