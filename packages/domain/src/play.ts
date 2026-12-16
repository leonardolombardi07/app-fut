import { mainSlot, type Group, type UsualSlot } from './group'
import type { CourtId, VenueId } from './ids'
import { courtsInUse, type VenueUse } from './place'
import type { TeamSize } from './lineup'
import type { Session } from './session'
import { formatTeamSize, type Court, type GameFormat, type Venue } from './venue'

/*
 * What football is played: the format (futsal, society, campo) and how many a
 * side. Both are facts of a court; a group's usual day may play the court with
 * another number a side, never another format (architecture.md section 21,
 * "How a group plays"). A group and a pelada ask here, so the order below
 * is written once. A new championship uses many courts at once: it reads
 * every one in use (`playsInUse`) and falls back to `groupPlay` with none.
 *
 * The court is the first that can be found of:
 *
 * 1. the court a place names;
 * 2. a court a later place names at the same venue (a pelada at its group's
 *    usual venue with no court of its own is on the usual court);
 * 3. the first court of the place's venue;
 *
 * then the same for the next place, which is how a pelada falls back to its
 * group's main usual day. A venue always has a court, so the next place is
 * only reached when a venue is not known.
 *
 * The one fallback, when no court is found at all: society, at the format's
 * usual size (`fallbackFormat`, `formatTeamSize`).
 */

/** Where something is played, as far as it says: a venue and maybe one of its courts. */
export type PlayedAt = { venueId: VenueId; courtId?: CourtId | undefined }

export type Play = {
  format: GameFormat
  /** Players per team, goalkeeper included. */
  playersPerTeam: TeamSize
  /** The court both were read from. Absent: no court was found, and these are the fallback. */
  court: Court | undefined
}

/** What is played where no court says: the one fallback. */
const fallbackFormat: GameFormat = 'society'

type Courts = Pick<Venue, 'id' | 'courts'>

/** The court played on, by the order above. */
export function courtPlayedOn(
  places: readonly PlayedAt[],
  venues: readonly Courts[],
): Court | undefined {
  for (const [index, place] of places.entries()) {
    const venue = venues.find((row) => row.id === place.venueId)
    if (venue === undefined) continue
    const named =
      place.courtId ??
      places
        .slice(index + 1)
        .find((later) => later.venueId === place.venueId && later.courtId !== undefined)?.courtId
    return venue.courts.find((court) => court.id === named) ?? venue.courts[0]
  }
  return undefined
}

/** How many a side a court is played with: its own number, else its format's. */
export function courtTeamSize(court: Pick<Court, 'format' | 'playersPerTeam'>): TeamSize {
  return court.playersPerTeam ?? formatTeamSize[court.format]
}

/** What one court is played as; with no court, the fallback. */
export function playOn(court: Court | undefined): Play {
  if (court === undefined) {
    return { format: fallbackFormat, playersPerTeam: formatTeamSize[fallbackFormat], court }
  }
  return { format: court.format, playersPerTeam: courtTeamSize(court), court }
}

/** What is played at the first of these places a court can be found for. */
function placePlay(places: readonly PlayedAt[], venues: readonly Courts[]): Play {
  return playOn(courtPlayedOn(places, venues))
}

/**
 * What a usual day plays: its court's format, and its own team size when it
 * says one (the group's override), else the court's.
 */
function slotPlay(
  slot: Pick<UsualSlot, 'venueId' | 'courtId' | 'playersPerTeam'>,
  venues: readonly Courts[],
): Play {
  const play = placePlay([slot], venues)
  return slot.playersPerTeam === undefined ? play : { ...play, playersPerTeam: slot.playersPerTeam }
}

/** What a group usually plays: what its main usual day says (`slotPlay`). */
export function groupPlay(group: Pick<Group, 'slots'>, venues: readonly Courts[]): Play {
  const main = mainSlot(group)
  return main === undefined ? placePlay([], venues) : slotPlay(main, venues)
}

/**
 * What a pelada plays: the format of its own court, else of its group's usual
 * one, and the team size the day itself keeps (it started from the court's
 * and may have been changed since).
 */
export function sessionPlay(
  session: Pick<Session, 'venueId' | 'courtId' | 'playersPerTeam'>,
  group: Pick<Group, 'slots'> | undefined,
  venues: readonly Courts[],
): Play {
  const main = group === undefined ? undefined : mainSlot(group)
  const usual = main === undefined ? [] : [main]
  const play = placePlay([session, ...usual], venues)
  return { ...play, playersPerTeam: session.playersPerTeam }
}

/**
 * How many a side a pelada's game is played with, stamped when it starts or
 * is entered (`MatchContext.session.playersPerTeam`, C30.1): on the day's own
 * court, the day's size (it may have been changed from the court's on
 * purpose); on another court of the day, that court's. A venue not known here
 * says nothing, and the day's size stands.
 */
export function matchTeamSize(
  session: Pick<Session, 'venueId' | 'courtId' | 'playersPerTeam'>,
  place: PlayedAt,
  venues: readonly Courts[],
): TeamSize {
  const own =
    place.venueId === session.venueId &&
    (place.courtId === undefined || place.courtId === session.courtId)
  if (own) return session.playersPerTeam
  const court = courtPlayedOn([place], venues)
  if (court === undefined) return session.playersPerTeam
  /* A day with no court of its own plays its venue's first: a game named on it is on the day's. */
  const days = courtPlayedOn([session], venues)
  return days?.id === court.id ? session.playersPerTeam : courtTeamSize(court)
}

/** One way the courts in use are played, with every court played that way. */
export type CourtPlay = {
  format: GameFormat
  playersPerTeam: TeamSize
  /** In the order they are used, the main place's first. Never empty. */
  courts: { venueId: VenueId; court: Court }[]
}

/**
 * Every way the courts a championship uses are played: courts of the same
 * format and size share one entry. A place whose venue is not known adds
 * nothing; a place with no courts named uses all of its venue's. Empty when
 * no court is in use, which is when `groupPlay` answers instead.
 */
export function playsInUse(uses: readonly VenueUse[], venues: readonly Courts[]): CourtPlay[] {
  const plays: CourtPlay[] = []
  for (const use of uses) {
    const venue = venues.find((row) => row.id === use.venueId)
    if (venue === undefined) continue
    for (const court of courtsInUse(venue, use)) {
      const play = playOn(court)
      const same = plays.find(
        (row) => row.format === play.format && row.playersPerTeam === play.playersPerTeam,
      )
      if (same === undefined) {
        plays.push({
          format: play.format,
          playersPerTeam: play.playersPerTeam,
          courts: [{ venueId: venue.id, court }],
        })
      } else {
        same.courts.push({ venueId: venue.id, court })
      }
    }
  }
  return plays
}

/**
 * How many a side the courts in use are played with, when that is not
 * `playersPerTeam`: each other size once, in order. Empty when they all
 * agree or no court is known. A day may differ from its courts on purpose
 * (a society court played five a side): the screens only warn.
 */
export function courtSizesApart(
  playersPerTeam: number | undefined,
  uses: readonly VenueUse[],
  venues: readonly Courts[],
): TeamSize[] {
  if (playersPerTeam === undefined) return []
  return playsInUse(uses, venues)
    .map((play) => play.playersPerTeam)
    .filter((size, index, all) => size !== playersPerTeam && all.indexOf(size) === index)
}

/** How many a side the one court in use is played with; absent unless exactly one court is. */
export function soleCourtSize(
  uses: readonly VenueUse[],
  venues: readonly Courts[],
): TeamSize | undefined {
  const plays = playsInUse(uses, venues)
  const [only] = plays
  return plays.length === 1 && only?.courts.length === 1 ? only.playersPerTeam : undefined
}
