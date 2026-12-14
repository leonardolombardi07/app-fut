import {
  competitionPlayers,
  mainSlot,
  placeList,
  playsInUse,
  presetFor,
  presetIds,
  type Competition,
  type CourtId,
  type Discipline,
  type Group,
  type PlayerId,
  type PresetId,
  type Stage,
  type StageNames,
  type Venue,
  type VenueId,
  type VenueUse,
} from '@repo/domain'
import { courtPlayedAs } from '../../-shared/championship-play'
import { blankDates, type DatesDraft } from '../../-shared/dates-field'
import { teamsOfCount, type DraftTeam } from '../../-shared/entrants'

/** A preset, a format built here stage by stage, or the stages of a past championship. */
export type FormatChoice =
  | { kind: 'preset'; preset: PresetId }
  | { kind: 'custom' }
  | { kind: 'copied'; stages: Stage[]; from: string }

/** Everything the flow asks, in one place: every step reads and writes it. */
export type Draft = {
  name: string
  teams: DraftTeam[]
  players: PlayerId[]
  /** Absent: none picked yet. */
  choice: FormatChoice | undefined
  /** The stages built by hand, kept while another format is tried. */
  custom: Stage[]
  /** Absent: as the preset has it. */
  thirdPlace: boolean | undefined
  twoLegs: boolean
  playCourt: CourtId | undefined
  /** Absent: not given yet. Nothing assumes how long a game is. */
  matchMinutes: number | undefined
  restMinutes: number
  /** The main place first; each with the courts it uses (none: all). */
  places: VenueUse[]
  dates: DatesDraft
  /** What only a copy carries: kept as the source had it. */
  copied: { source: Competition; discipline: Discipline; timeZone: string } | undefined
  /** A championship of no group only: its address as typed. Absent: made from the name. */
  address: string | undefined
}

/**
 * The least that is said about a championship: a name, how many teams, a
 * format, when, how long a game is; and for one of no group, its address.
 */
export type Missing = 'name' | 'teams' | 'format' | 'dates' | 'minutes' | 'address'

export const fewestTeams = 3

const startingTeams = 4

/** A new championship starts at the group's main usual place; nowhere where it has none in sight. */
function placesOf(main: { venueId: VenueId } | undefined): VenueUse[] {
  return main === undefined ? [] : [{ venueId: main.venueId, courtIds: [] }]
}

/** No group: no usual place to start from. */
export function blankDraft(group: Group | undefined): Draft {
  return {
    // No name is made up.
    name: '',
    teams: teamsOfCount([], startingTeams),
    players: [],
    choice: undefined,
    custom: [],
    thirdPlace: undefined,
    twoLegs: false,
    playCourt: undefined,
    matchMinutes: undefined,
    restMinutes: 0,
    places: placesOf(group === undefined ? undefined : mainSlot(group)),
    dates: blankDates,
    copied: undefined,
    address: undefined,
  }
}

/** A preset's stages with the two switches its block offers. */
export function adjusted(
  stages: Stage[],
  options: { thirdPlace: boolean; twoLegs: boolean },
): Stage[] {
  return stages.map((stage) =>
    stage.kind === 'knockout' && stage.rounds === undefined
      ? {
          ...stage,
          thirdPlace: options.thirdPlace,
          tie: options.twoLegs ? { ...stage.tie, legs: 2 } : stage.tie,
        }
      : stage,
  )
}

/**
 * Only while its stages are still what that preset makes: a format changed
 * afterwards keeps the preset's name on the championship, so then its own
 * stages are what a copy takes.
 */
export function presetOf(competition: Competition, names: StageNames): PresetId | undefined {
  const preset = presetIds.find((id) => id === competition.preset)
  if (preset === undefined) return undefined
  const fit = presetFor(preset, competition.teams.length, names)
  if (!fit.fits) return undefined
  const knockouts = competition.stages.filter((stage) => stage.kind === 'knockout')
  const rebuilt = adjusted(fit.stages, {
    thirdPlace: knockouts.some((stage) => stage.thirdPlace),
    twoLegs: knockouts.some((stage) => stage.tie.legs === 2),
  })
  return JSON.stringify(rebuilt) === JSON.stringify(competition.stages) ? preset : undefined
}

/**
 * A new edition of a past championship: its teams, format, places and rules.
 * What was already typed stays (the name, the dates), and so does everyone
 * already picked, joined by the source's players still in the group.
 */
export function draftFrom(
  source: Competition,
  current: Draft,
  names: StageNames,
  /** Who is in the group now: someone who left does not come back with the copy. */
  members: ReadonlySet<PlayerId>,
  venues: readonly Venue[],
): Draft {
  const preset = presetOf(source, names)
  const knockouts = source.stages.filter((stage) => stage.kind === 'knockout')
  const places = placeList({
    main: source.venueId === undefined ? undefined : { venueId: source.venueId },
    uses: source.places ?? [],
  })
  const sourcePlayers = competitionPlayers(source).filter((id) => members.has(id))
  return {
    name: current.name,
    teams: [...source.teams]
      .sort((a, b) => a.order - b.order)
      .map((team) => ({ key: team.id, name: team.name ?? '', colours: team.colours })),
    players: [...new Set([...current.players, ...sourcePlayers])],
    choice:
      preset === undefined
        ? { kind: 'copied', stages: source.stages, from: source.name }
        : { kind: 'preset', preset },
    custom: current.custom,
    thirdPlace: knockouts.length === 0 ? undefined : knockouts.some((stage) => stage.thirdPlace),
    twoLegs: knockouts.some((stage) => stage.tie.legs === 2),
    playCourt: courtPlayedAs(playsInUse(places, venues), source),
    matchMinutes: source.matchMinutes,
    restMinutes: source.restMinutes,
    places,
    dates: current.dates,
    copied: { source, discipline: source.discipline, timeZone: source.timeZone },
    address: current.address,
  }
}

/** Back to nothing, but what was typed or picked: the name, the dates, the players, a format built by hand. */
export function freshFrom(group: Group, current: Draft): Draft {
  return {
    ...blankDraft(group),
    name: current.name,
    players: current.players,
    custom: current.custom,
    dates: current.dates,
  }
}
