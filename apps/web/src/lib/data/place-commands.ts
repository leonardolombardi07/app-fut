import {
  CompetitionId,
  MatchId,
  SessionId,
  competitionPlaces,
  matchPlaceAt,
  placeOfMatch,
  sessionPlaces,
  storedUses,
  type MatchPlace,
  type VenueId,
  type VenueUse,
} from '@repo/domain'
import { collections } from './collections'
import { reportStale, reversible, send } from './send'

/*
 * Where sessions, championships and matches are played (architecture.md
 * section 18, "Places"). Each is compare-and-set and undoable: the undo is the
 * same command back, and only while nobody changed it since.
 */

/** A session's places: its default venue and court, and the other venues and courts in use. */
export type SessionPlaceSet = { main: MatchPlace; uses: VenueUse[] }

/** A championship's places: its main venue (`null`: none yet) and the others. */
export type CompetitionPlaceSet = { main: VenueId | null; uses: VenueUse[] }

function sessionPlaceSet(sessionId: SessionId): SessionPlaceSet | undefined {
  const session = collections().sessions.get(sessionId)
  if (!session) return undefined
  return {
    main: matchPlaceAt(session.venueId, session.courtId),
    uses: storedUses(sessionPlaces(session)),
  }
}

/** The places a session uses. The default moves only before the day. */
export function setSessionPlaces(input: {
  sessionId: string
  places: SessionPlaceSet
}): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  function read() {
    return sessionPlaceSet(sessionId)
  }
  return reversible<SessionPlaceSet>({
    label: { id: 'change.places' },
    read,
    write(after) {
      const before = read()
      return before === undefined
        ? Promise.resolve(reportStale())
        : send('setSessionPlaces', { sessionId, before, after })
    },
    next: {
      main: input.places.main,
      uses: storedUses({ main: input.places.main, uses: input.places.uses }),
    },
  })
}

function competitionPlaceSet(competitionId: CompetitionId): CompetitionPlaceSet | undefined {
  const competition = collections().competitions.get(competitionId)
  if (!competition) return undefined
  return {
    main: competition.venueId ?? null,
    uses: storedUses(competitionPlaces(competition)),
  }
}

/** The places a championship's games use. A game keeps its court. */
export function setCompetitionPlaces(input: {
  competitionId: string
  places: CompetitionPlaceSet
}): Promise<boolean> {
  const competitionId = CompetitionId.parse(input.competitionId)
  function read() {
    return competitionPlaceSet(competitionId)
  }
  const { main, uses } = input.places
  return reversible<CompetitionPlaceSet>({
    label: { id: 'change.places' },
    read,
    write(after) {
      const before = read()
      return before === undefined
        ? Promise.resolve(reportStale())
        : send('setCompetitionPlaces', { competitionId, before, after })
    },
    next: { main, uses: storedUses({ main: main === null ? undefined : { venueId: main }, uses }) },
  })
}

/** Where one session match was played. */
export function setMatchPlace(input: { matchId: string; place: MatchPlace }): Promise<boolean> {
  const matchId = MatchId.parse(input.matchId)
  function read(): MatchPlace | undefined {
    const match = collections().matches.get(matchId)
    if (match?.context.kind !== 'session') return undefined
    const session = collections().sessions.get(match.context.sessionId)
    return session && placeOfMatch(match, session, collections().venues.toArray)
  }
  return reversible<MatchPlace>({
    label: { id: 'change.match.place' },
    read,
    write(after) {
      const before = read()
      return before === undefined
        ? Promise.resolve(reportStale())
        : send('setMatchPlace', { matchId, before, after })
    },
    next: input.place,
  })
}
