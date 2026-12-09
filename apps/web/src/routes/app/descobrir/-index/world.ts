import {
  can,
  evaluateEntry,
  outsiderProfile,
  ruleForStanding,
  type EntryDecision,
  type Group,
  type GroupId,
  type NetworkFacts,
  type OpenCall,
  type OpenCallId,
  type Player,
  type PlayerId,
  type SessionId,
  type Standing,
  type TrustProfile,
  type Venue,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  useCallCompetitions,
  useCallSessions,
  useGroups,
  useMembershipsOf,
  usePlayers,
  useVenues,
  type CallCompetition,
  type CallCompetitionTeam,
  type CallSession,
} from '@/lib/data'

/* Read once for the whole screen instead of once per card. */
export type World = {
  groups: ReadonlyMap<GroupId, Group>
  /** The peladas behind the calls, from every group (`callSessions`). */
  sessions: ReadonlyMap<SessionId, CallSession>
  venues: ReadonlyMap<string, Venue>
  /** The championships behind the calls, by call id, from every group (`callCompetitions`). */
  competitions: ReadonlyMap<OpenCallId, CallCompetition>
  players: ReadonlyMap<PlayerId, Player>
}

export function useWorld(calls: readonly OpenCall[]): World {
  const groups = useGroups()
  const sessions = useCallSessions(calls)
  const venues = useVenues()
  const competitions = useCallCompetitions(calls)
  const players = usePlayers()
  return useMemo(
    () => ({
      groups: new Map(groups.map((row) => [row.id, row])),
      sessions,
      venues: new Map(venues.map((row) => [row.id, row])),
      competitions,
      players,
    }),
    [groups, sessions, venues, competitions, players],
  )
}

/** `undefined` if a row it points at is gone. */
export type Subject =
  | { kind: 'session'; group: Group; session: CallSession; venue: Venue | undefined }
  | {
      kind: 'competitionTeam'
      group: Group
      competition: CallCompetition
      team: CallCompetitionTeam
      venue: Venue | undefined
    }
  | {
      kind: 'competitionEntry'
      group: Group
      competition: CallCompetition
      venue: Venue | undefined
    }

export function subjectOf(call: OpenCall, world: World): Subject | undefined {
  const group = world.groups.get(call.groupId)
  if (!group) return undefined
  switch (call.kind) {
    case 'session': {
      const session = world.sessions.get(call.sessionId)
      if (!session) return undefined
      return { kind: 'session', group, session, venue: world.venues.get(session.venueId) }
    }
    case 'competitionTeam':
    case 'competitionEntry': {
      const competition = world.competitions.get(call.id)
      if (!competition) return undefined
      const venue =
        competition.venueId === undefined ? undefined : world.venues.get(competition.venueId)
      if (call.kind === 'competitionEntry') {
        return { kind: 'competitionEntry', group, competition, venue }
      }
      const team = competition.teams.find((row) => row.id === call.teamId)
      return team ? { kind: 'competitionTeam', group, competition, team, venue } : undefined
    }
  }
}

/** Whether a call is still ahead: its session not played, its championship not over. */
export function isAhead(subject: Subject, now: string): boolean {
  switch (subject.kind) {
    case 'session':
      return subject.session.status === 'scheduled' && subject.session.startsAt > now
    case 'competitionTeam':
    case 'competitionEntry':
      return subject.competition.status !== 'finished'
  }
}

export type Viewer = {
  playerId: PlayerId
  /** `undefined` for a minor, who never plays across groups. */
  card: NetworkFacts | undefined
  standingIn: (groupId: GroupId) => Standing
  /** Groups whose calls the viewer answers. */
  manages: ReadonlySet<GroupId>
  /** The viewer's facts in their home group, from the screen's one set of insights. */
  home: { groupId: GroupId; profile: TrustProfile } | undefined
}

export function useViewerStanding(playerId: PlayerId) {
  const memberships = useMembershipsOf(playerId)
  return useMemo(() => {
    const roles = new Map(memberships.map((row) => [row.groupId, row.role]))
    function standingIn(groupId: GroupId): Standing {
      return roles.get(groupId) ?? 'outsider'
    }
    return {
      standingIn,
      manages: new Set(
        memberships.filter((row) => can(row.role, 'call.manage')).map((row) => row.groupId),
      ),
    }
  }, [memberships])
}

/** A hint only: the server decides, and it holds members to the group's own facts about them. */
export function decisionFor(call: OpenCall, viewer: Viewer): EntryDecision | 'minor' {
  if (!viewer.card) return 'minor'
  const standing = viewer.standingIn(call.groupId)
  const rule = ruleForStanding(call.policy, standing)
  const profile =
    viewer.home?.groupId === call.groupId
      ? viewer.home.profile
      : outsiderProfile(viewer.card, { vouched: false, hasDebt: false })
  return evaluateEntry(rule, profile)
}
