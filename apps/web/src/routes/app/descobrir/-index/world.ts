import {
  can,
  competitionTeamLabel,
  evaluateEntry,
  outsiderProfile,
  ruleForStanding,
  type Centavos,
  type DiscoverFeedItem,
  type EntryDecision,
  type GameFormat,
  type Instant,
  type Group,
  type GroupId,
  type NetworkFacts,
  type OpenCall,
  type OpenCallId,
  type PlayerId,
  type SessionId,
  type Standing,
  type TeamLabel,
  type TrustProfile,
  type Venue,
  type VenueId,
} from '@repo/domain'
import { useMemo } from 'react'
import {
  useCallCompetitions,
  useCallSessions,
  useGroupsIn,
  useMembershipsOf,
  useVenuesIn,
  type CallCompetition,
  type CallCompetitionTeam,
  type CallSession,
  type FreePlayer,
} from '@/lib/data'
import { type CandidateFace } from '../../-shared/hiring/candidate-table'
import { shownPolicy } from '../../-shared/shown-policy'

/* Read once for the whole screen instead of once per card. */
export type World = {
  /** The calls' own groups: the viewer's, in their groups' core. */
  groups: ReadonlyMap<GroupId, Group>
  /** The peladas behind the calls, from every group (`callSessions`). */
  sessions: ReadonlyMap<SessionId, CallSession>
  /** The venues those peladas and championships name, never the whole directory. */
  venues: ReadonlyMap<string, Venue>
  /** The championships behind the calls, by call id, from every group (`callCompetitions`). */
  competitions: ReadonlyMap<OpenCallId, CallCompetition>
}

export function useWorld(calls: readonly OpenCall[]): World {
  const groupIds = useMemo(() => [...new Set(calls.map((call) => call.groupId))], [calls])
  const groups = useGroupsIn(groupIds)
  const sessions = useCallSessions(calls)
  const competitions = useCallCompetitions(calls)
  const venueIds = useMemo(
    () => [
      ...new Set<VenueId>([
        ...[...sessions.values()].map((session) => session.venueId),
        ...[...competitions.values()].flatMap((competition) =>
          competition.venueId === undefined ? [] : [competition.venueId],
        ),
      ]),
    ],
    [sessions, competitions],
  )
  const venues = useVenuesIn(venueIds)
  return useMemo(
    () => ({
      groups: new Map(groups.map((row) => [row.id, row])),
      sessions,
      venues: new Map(venues.map((row) => [row.id, row])),
      competitions,
    }),
    [groups, sessions, venues, competitions],
  )
}

/** A free player's face as `freePlayers` sends it: adults only, so no age to check. */
export function faceOfFree({ player }: FreePlayer): CandidateFace {
  return {
    id: player.playerId,
    firstName: player.firstName,
    ...(player.lastName === undefined ? {} : { lastName: player.lastName }),
    ...(player.nickname === undefined ? {} : { nickname: player.nickname }),
    ...(player.photo === undefined ? {} : { photo: player.photo }),
    ageBand: 'adult',
  }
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

/**
 * What a call's card and the top of its panel show of what it is for: the
 * same words from a feed page (`discoverFeed`) and from the lists.
 */
export type CallLabels = {
  groupName: string
  venue: { id: VenueId; name: string; neighborhood: string } | undefined
  about:
    | { kind: 'session'; startsAt: Instant; playersPerTeam: number }
    | {
        kind: 'competition'
        name: string
        format: GameFormat
        playersPerTeam: number
        /** Told on a call for teams only. */
        entryFee: Centavos | undefined
        /** The call's own team. */
        team: TeamLabel | undefined
      }
}

export function labelsOf(subject: Subject): CallLabels {
  const venue = subject.venue
  const base = {
    groupName: subject.group.name,
    venue:
      venue === undefined
        ? undefined
        : { id: venue.id, name: venue.name, neighborhood: venue.neighborhood },
  }
  if (subject.kind === 'session') {
    return {
      ...base,
      about: {
        kind: 'session',
        startsAt: subject.session.startsAt,
        playersPerTeam: subject.session.playersPerTeam,
      },
    }
  }
  const { competition } = subject
  return {
    ...base,
    about: {
      kind: 'competition',
      name: competition.name,
      format: competition.format,
      playersPerTeam: competition.playersPerTeam,
      entryFee: competition.entryFee,
      team:
        subject.kind === 'competitionTeam'
          ? competitionTeamLabel(competition, subject.team)
          : undefined,
    },
  }
}

/** `undefined` if the page left out what the call is for (it never does for a card it sends). */
export function labelsOfItem(item: DiscoverFeedItem): CallLabels | undefined {
  const base = {
    groupName: item.groupName,
    venue:
      item.venue === undefined
        ? undefined
        : { id: item.venue.venueId, name: item.venue.name, neighborhood: item.venue.neighborhood },
  }
  if (item.session !== undefined) {
    return {
      ...base,
      about: {
        kind: 'session',
        startsAt: item.session.startsAt,
        playersPerTeam: item.session.playersPerTeam,
      },
    }
  }
  const competition = item.competition
  if (competition === undefined) return undefined
  const team = competition.team
  return {
    ...base,
    about: {
      kind: 'competition',
      name: competition.name,
      format: competition.format,
      playersPerTeam: competition.playersPerTeam,
      entryFee: competition.entryFee,
      team:
        team === undefined
          ? undefined
          : team.name === undefined
            ? { kind: 'ordinal', ordinal: team.ordinal }
            : { kind: 'name', name: team.name },
    },
  }
}

/**
 * A feed page's call as the call parts read one: the only application on it
 * is the viewer's own, and how many places are left comes with it (`left`).
 */
export function callOfItem(item: DiscoverFeedItem, viewerId: PlayerId): OpenCall {
  /* `left` and `mine` ride along unread: the parts take `left` apart, and `mine` is in `applications`. */
  const call = item.call
  switch (call.kind) {
    case 'session':
      return {
        ...call,
        applications: call.mine === undefined ? [] : [{ ...call.mine, playerId: viewerId }],
      }
    case 'competitionTeam':
      return {
        ...call,
        applications: call.mine === undefined ? [] : [{ ...call.mine, playerId: viewerId }],
      }
    case 'competitionEntry':
      return {
        ...call,
        applications: call.mine === undefined ? [] : [{ ...call.mine, playerId: viewerId }],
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
  const rule = ruleForStanding(shownPolicy(call.policy), standing)
  const profile =
    viewer.home?.groupId === call.groupId
      ? viewer.home.profile
      : outsiderProfile(viewer.card, { vouched: false, hasDebt: false })
  return evaluateEntry(rule, profile)
}
