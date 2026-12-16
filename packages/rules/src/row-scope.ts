import { type ResourceName } from '@repo/domain'

/*
 * Whose a row is and which day it belongs to, from the row alone and its
 * parents: the scope the read rules ask of every row (`list-as-read.ts`), and
 * the one the API's typed store writes beside it (`apps/api` `typed-store.ts`).
 * Pure, so the API and the money and trust suite run the same cut.
 */

/**
 * Whose a row is. `group`: the row says it (`groupId`); `self`: the row is
 * the group; `parent`: through the row it belongs to (`scopeOfRow`); the
 * rest are shared things, each its own scope.
 */
export type RowOwner = 'group' | 'self' | 'parent' | 'player' | 'venue' | 'club'

/** Each resource's owner. */
export const rowOwners = {
  players: 'player',
  people: 'player',
  venues: 'venue',
  venueChanges: 'venue',
  clubs: 'club',
  bookings: 'venue',
  venueMedia: 'venue',
  groups: 'self',
  attributeChanges: 'group',
  invites: 'group',
  sessions: 'group',
  attendances: 'parent',
  teams: 'parent',
  nextMatches: 'parent',
  teamDrafts: 'parent',
  tallies: 'parent',
  ties: 'group',
  matches: 'parent',
  matchEvents: 'parent',
  ledger: 'group',
  attachments: 'group',
  photos: 'player',
  mediaFiles: 'parent',
  media: 'group',
  mediaNotes: 'parent',
  pools: 'group',
  paymentClaims: 'group',
  competitions: 'group',
  rulings: 'parent',
  competitionLog: 'parent',
  noticesSeen: 'parent',
  series: 'group',
  polls: 'parent',
  competitionPolls: 'parent',
  vouches: 'group',
  openCalls: 'group',
  availabilities: 'player',
  reviews: 'group',
  overrides: 'group',
  groupInvitations: 'group',
  playerLinks: 'group',
  ballots: 'parent',
  /* An application row carries its call's group (C30.12). */
  callApplications: 'group',
} as const satisfies Record<ResourceName, RowOwner>

/** Reads a parent row by resource and key. */
export type RowLookup = (resource: ResourceName, key: string) => unknown

function field(row: unknown, name: string): string | undefined {
  if (typeof row !== 'object' || row === null || !(name in row)) return undefined
  const value: unknown = Reflect.get(row, name)
  return typeof value === 'string' ? value : undefined
}

function nested(row: unknown, outer: string, name: string): string | undefined {
  if (typeof row !== 'object' || row === null || !(outer in row)) return undefined
  return field(Reflect.get(row, outer), name)
}

function groupOf(
  lookup: RowLookup,
  resource: 'sessions' | 'competitions' | 'media',
  id: string | undefined,
): string {
  const parent = id === undefined ? undefined : lookup(resource, id)
  const group = field(parent, 'groupId')
  if (group !== undefined) return `g:${group}`
  /* A championship run by no group is a scope of its own. */
  if (resource === 'competitions' && parent !== undefined && id !== undefined) return `k:${id}`
  throw new Error(`No group for ${resource} ${String(id)}`)
}

function contextScope(lookup: RowLookup, row: unknown): string {
  const session = nested(row, 'context', 'sessionId')
  if (session !== undefined) return groupOf(lookup, 'sessions', session)
  return groupOf(lookup, 'competitions', nested(row, 'context', 'competitionId'))
}

/**
 * Whose a row is: `g:<group>`, `p:<player>`, `v:<venue>` or `c:<club>`. Rows
 * that reach their group through a parent ask `lookup` for it.
 */
export function scopeOfRow(resource: ResourceName, row: unknown, lookup: RowLookup): string {
  function must(value: string | undefined, what: string): string {
    if (value === undefined) throw new Error(`A row of ${resource} has no ${what}`)
    return value
  }
  switch (rowOwners[resource]) {
    case 'self':
      return `g:${must(field(row, 'id'), 'id')}`
    case 'group': {
      const group = field(row, 'groupId')
      /* An open championship or league belongs to no group: it is its own scope. */
      if (group === undefined && resource === 'competitions')
        return `k:${must(field(row, 'id'), 'id')}`
      if (group === undefined && resource === 'series') return `s:${must(field(row, 'id'), 'id')}`
      return `g:${must(group, 'groupId')}`
    }
    case 'player': {
      /*
       * A Person, and a Player of today's shape, is its own scope; a Player
       * that says its group (P2's shape) is its group's
       * (docs/design/person-player.md).
       */
      if (resource === 'people') return `p:${must(field(row, 'id'), 'id')}`
      if (resource === 'players') {
        const group = field(row, 'groupId')
        return group === undefined ? `p:${must(field(row, 'id'), 'id')}` : `g:${group}`
      }
      /* A post names its Person as `personId` from shape 18, `playerId` before (C30.15). */
      if (resource === 'availabilities') {
        return `p:${must(field(row, 'personId') ?? field(row, 'playerId'), 'person')}`
      }
      return `p:${must(field(row, 'playerId'), 'player')}`
    }
    case 'venue':
      return `v:${must(resource === 'venues' ? field(row, 'id') : field(row, 'venueId'), 'venue')}`
    case 'club':
      return `c:${must(field(row, 'id'), 'id')}`
    case 'parent':
      break
  }
  if (resource === 'matches' || resource === 'teamDrafts' || resource === 'ballots') {
    return contextScope(lookup, row)
  }
  if (resource === 'matchEvents') {
    return contextScope(lookup, lookup('matches', must(field(row, 'matchId'), 'matchId')))
  }
  if (competitionChildren.has(resource)) {
    return groupOf(lookup, 'competitions', field(row, 'competitionId'))
  }
  if (resource === 'mediaNotes') return groupOf(lookup, 'media', field(row, 'mediaId'))
  if (resource === 'mediaFiles') {
    const group = nested(row, 'owner', 'groupId')
    return group === undefined
      ? `v:${must(nested(row, 'owner', 'venueId'), 'owner')}`
      : `g:${group}`
  }
  /* attendances, teams, nextMatches, tallies, polls */
  return groupOf(lookup, 'sessions', field(row, 'sessionId'))
}

/** A day's own rows besides the session itself: they say their session. */
const dayChildren = new Set<string>(['attendances', 'teams', 'nextMatches', 'tallies', 'polls'])

/**
 * The pelada day a day's own row belongs to (the session itself, its matches
 * and their events, its teams, answers, next match and tally), else
 * undefined: what someone hired from outside to play it reads, its polls
 * included
 * (`hiredDays` in `@repo/domain`).
 */
export function sessionOfRow(
  resource: string,
  row: unknown,
  lookup: RowLookup,
): string | undefined {
  if (resource === 'sessions') return field(row, 'id')
  if (dayChildren.has(resource)) return field(row, 'sessionId')
  if (resource === 'matches') return nested(row, 'context', 'sessionId')
  if (resource === 'matchEvents') {
    const match = field(row, 'matchId')
    return match === undefined
      ? undefined
      : nested(lookup('matches', match), 'context', 'sessionId')
  }
  return undefined
}

const competitionChildren = new Set<ResourceName>([
  'rulings',
  'competitionLog',
  'noticesSeen',
  'competitionPolls',
])
