import { type ResourceName, type Row } from '@repo/domain'
import { type Db } from './db'

/*
 * What a deletion hides. A deleted thing keeps its row, and so does everything
 * that belongs to it: reads skip them, and restoring is taking the tombstone
 * away. Money is never hidden by a pelada or a championship: the caixa keeps
 * its entries (only a whole group takes its caixa with it).
 *
 * The real API does the same in its scoped read helpers (architecture.md
 * section 8, "Deleting").
 */

/** Ids out of sight of one kind: only ever asked one id at a time. */
export type HiddenIds = { has: (id: string) => boolean }

/** The ids out of sight, by what they are. */
export type Hidden = {
  groups: HiddenIds
  sessions: HiddenIds
  competitions: HiddenIds
  venues: HiddenIds
  matches: HiddenIds
  media: HiddenIds
  /** Drafts of teams taken away one by one (`removeTeamDraft`). */
  teamDrafts: HiddenIds
}

export function hiddenOf(db: Db): Hidden {
  const deletions = db.deletions()
  function ids(kind: 'group' | 'session' | 'competition' | 'venue' | 'teamDraft'): Set<string> {
    return new Set(deletions.filter((row) => row.kind === kind).map((row) => row.id))
  }
  const groups = ids('group')
  const sessions = ids('session')
  for (const session of db.rows('sessions')) {
    if (groups.has(session.groupId)) sessions.add(session.id)
  }
  const competitions = ids('competition')
  for (const competition of db.rows('competitions')) {
    if (competition.groupId !== undefined && groups.has(competition.groupId)) {
      competitions.add(competition.id)
    }
  }
  const matches = new Set<string>()
  for (const match of db.rows('matches')) {
    const gone =
      match.context.kind === 'session'
        ? sessions.has(match.context.sessionId)
        : competitions.has(match.context.competitionId)
    if (gone) matches.add(match.id)
  }
  const media = new Set<string>()
  for (const item of db.rows('media')) {
    const gone =
      groups.has(item.groupId) ||
      (item.context.kind === 'session'
        ? sessions.has(item.context.sessionId)
        : competitions.has(item.context.competitionId))
    if (gone) media.add(item.id)
  }
  return {
    groups,
    sessions,
    competitions,
    venues: ids('venue'),
    matches,
    media,
    teamDrafts: ids('teamDraft'),
  }
}

/**
 * `hiddenOf`, asked by key: each id is looked up with the tombstones of what
 * it is and of its parents (a session's or championship's group, a match's
 * day or championship, a media item's group and context). The same answer as
 * `hiddenOf` for every id, without reading every tombstone and every row: the
 * check a command's input gets before it runs, as the scoped loader's resolve
 * statement does it (C22.8 part 2, [d]).
 */
export function keyedHidden(db: Db): Hidden {
  const groups: HiddenIds = { has: (id) => db.deletion('group', id) !== undefined }
  const sessions: HiddenIds = {
    has(id) {
      if (db.deletion('session', id) !== undefined) return true
      const session = db.get('sessions', id)
      return session !== undefined && groups.has(session.groupId)
    },
  }
  const competitions: HiddenIds = {
    has(id) {
      if (db.deletion('competition', id) !== undefined) return true
      const groupId = db.get('competitions', id)?.groupId
      return groupId !== undefined && groups.has(groupId)
    },
  }
  function contextHidden(
    context:
      { kind: 'session'; sessionId: string } | { kind: 'competition'; competitionId: string },
  ): boolean {
    return context.kind === 'session'
      ? sessions.has(context.sessionId)
      : competitions.has(context.competitionId)
  }
  return {
    groups,
    sessions,
    competitions,
    venues: { has: (id) => db.deletion('venue', id) !== undefined },
    matches: {
      has(id) {
        const match = db.get('matches', id)
        return match !== undefined && contextHidden(match.context)
      },
    },
    media: {
      has(id) {
        const item = db.get('media', id)
        return item !== undefined && (groups.has(item.groupId) || contextHidden(item.context))
      },
    },
    teamDrafts: { has: (id) => db.deletion('teamDraft', id) !== undefined },
  }
}

/** The fields that say what a row belongs to, wherever it sits in the row. */
const owners = {
  groupId: 'groups',
  sessionId: 'sessions',
  competitionId: 'competitions',
  venueId: 'venues',
  matchId: 'matches',
  mediaId: 'media',
} as const satisfies Record<string, keyof Hidden>

/** A resource whose own id is one of the hidden kinds. */
const ownIds: Partial<Record<ResourceName, keyof Hidden>> = {
  groups: 'groups',
  sessions: 'sessions',
  competitions: 'competitions',
  venues: 'venues',
  matches: 'matches',
  media: 'media',
  teamDrafts: 'teamDrafts',
}

function field(row: object, key: string): unknown {
  return key in row ? (row as Record<string, unknown>)[key] : undefined
}

/** Whether any id in the object, or in its `context`, is out of sight. */
function ownedByHidden(row: object, hidden: Hidden): boolean {
  for (const [key, kind] of Object.entries(owners)) {
    const value = field(row, key)
    if (typeof value === 'string' && hidden[kind].has(value)) return true
  }
  const context = field(row, 'context')
  return typeof context === 'object' && context !== null && ownedByHidden(context, hidden)
}

export function isHidden<Name extends ResourceName>(
  name: Name,
  row: Row<Name>,
  hidden: Hidden,
): boolean {
  /* Money is not lost with a pelada or a championship: only with its group. */
  if (name === 'ledger') {
    const entry = row as Row<'ledger'>
    return hidden.groups.has(entry.groupId)
  }
  /* A venue's agenda keeps every booking it had, whoever booked it. */
  if (name === 'bookings') {
    const booking = row as Row<'bookings'>
    return hidden.venues.has(booking.venueId)
  }
  const own = ownIds[name]
  if (own !== undefined && hidden[own].has((row as { id: string }).id)) return true
  return ownedByHidden(row, hidden)
}

export function visibleRows<Name extends ResourceName>(db: Db, name: Name): Row<Name>[] {
  const hidden = hiddenOf(db)
  return db.rows(name).filter((row) => !isHidden(name, row, hidden))
}

/**
 * Whether a command's input names something deleted. Such a command is refused
 * as not found, as the thing is for everyone else; the commands that restore
 * look at their own target themselves.
 */
export function namesHidden(input: unknown, hidden: Hidden): boolean {
  return typeof input === 'object' && input !== null && ownedByHidden(input, hidden)
}
