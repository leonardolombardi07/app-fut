import {
  subjectKey,
  type CompetitionId,
  type GroupId,
  type PersonId,
  type ResourceName,
  type Row,
  type SessionId,
  type SubjectKey,
} from '@repo/domain'
import { type Collection } from '@tanstack/react-db'
import { useSyncExternalStore } from 'react'
import { subjectCollections } from './collections'
import { onStore } from './store'

/*
 * What a read hook of the subject layer starts from (docs/design/data-loading.md
 * section 4): the subjects it names, and the collection of one resource across
 * every held subject. A hook waits for its subjects first (`useSubjectsReady`),
 * then keeps only the rows of what it was asked: rows of other held subjects
 * share the collection.
 */

export function daySubject(sessionId: SessionId | string): SubjectKey {
  return subjectKey('day', sessionId)
}

export function cupSubject(competitionId: CompetitionId | string): SubjectKey {
  return subjectKey('cup', competitionId)
}

export function coreSubject(groupId: GroupId | string): SubjectKey {
  return subjectKey('core', groupId)
}

/** A person's own subject: their Players, invitations to groups and links. */
export function meSubject(personId: PersonId | string): SubjectKey {
  return subjectKey('me', personId)
}

/** The subject that holds a match's rows: its day's, or its championship's. */
export function subjectOfContext(
  context: { kind: 'session'; sessionId: string } | { kind: 'competition'; competitionId: string },
): SubjectKey {
  return context.kind === 'session'
    ? daySubject(context.sessionId)
    : cupSubject(context.competitionId)
}

/** The subject that holds one game's rows. */
export function subjectOfMatch(match: {
  context: { kind: 'session'; sessionId: string } | { kind: 'competition'; competitionId: string }
}): SubjectKey {
  return subjectOfContext(match.context)
}

/** Each key once, in the order first named, so a list of holds stays stable. */
export function distinctKeys(keys: readonly SubjectKey[]): SubjectKey[] {
  return [...new Set(keys)]
}

function nothing(): undefined {
  return undefined
}

/**
 * One resource's subject collection, once the store has opened it. Always
 * there after `useSubjectsReady` named a subject; `undefined` only while
 * nothing was named (no subject to wait for).
 */
export function useSubjectRows<Name extends ResourceName>(
  name: Name,
): Collection<Row<Name>, string> | undefined {
  return useSyncExternalStore(onStore, () => subjectCollections()[name], nothing)
}

/**
 * For a command's closure, outside a component: one resource's rows across
 * the held subjects, as they show now (waiting commands laid over). Empty
 * while the store is not open. A closure acts only on what its screen
 * shows, so its screen holds the subject these rows come from.
 */
export function rowsNow<Name extends ResourceName>(name: Name): Row<Name>[] {
  return subjectCollections()[name]?.toArray ?? []
}

/** One row as `rowsNow` sees it: `undefined` when it is not in any held subject. */
export function rowNow<Name extends ResourceName>(name: Name, id: string): Row<Name> | undefined {
  return subjectCollections()[name]?.get(id)
}
