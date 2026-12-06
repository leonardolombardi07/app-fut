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

/** The ids out of sight, by what they are. */
export type Hidden = {
  groups: ReadonlySet<string>
  sessions: ReadonlySet<string>
  competitions: ReadonlySet<string>
  venues: ReadonlySet<string>
  matches: ReadonlySet<string>
  media: ReadonlySet<string>
  /** Drafts of teams taken away one by one (`removeTeamDraft`). */
  teamDrafts: ReadonlySet<string>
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
