import { z } from 'zod'
import { PlayerContact } from './contact'
import { CountryCode } from './country'
import { Attributes } from './attributes'
import { PlayerStanding } from './player-standing'
import { GroupId, Instant, LocalDate, MembershipId, PersonId, PhotoId, PlayerId } from './ids'
import { Playstyles } from './playstyle'
import { isMinorOn } from './minor'

/**
 * Where on the pitch someone plays, as Brazilian football names it, in pitch order:
 * from the goal out, right before left.
 */
export const Position = z.enum([
  'goalkeeper',
  'centreBack',
  'rightBack',
  'leftBack',
  'defensiveMidfielder',
  'centralMidfielder',
  'attackingMidfielder',
  'rightMidfielder',
  'leftMidfielder',
  'rightWinger',
  'leftWinger',
  'secondStriker',
  'striker',
])
export type Position = z.infer<typeof Position>

/**
 * The broad line a position belongs to. Never stored: derived with `lineOf`, so a
 * player's position and line cannot disagree. Ratings, the balancer and lineups use it.
 */
export const Line = z.enum(['goalkeeper', 'defender', 'midfielder', 'forward'])
export type Line = z.infer<typeof Line>

const lines: Record<Position, Line> = {
  goalkeeper: 'goalkeeper',
  centreBack: 'defender',
  rightBack: 'defender',
  leftBack: 'defender',
  defensiveMidfielder: 'midfielder',
  centralMidfielder: 'midfielder',
  attackingMidfielder: 'midfielder',
  rightMidfielder: 'midfielder',
  leftMidfielder: 'midfielder',
  rightWinger: 'forward',
  leftWinger: 'forward',
  secondStriker: 'forward',
  striker: 'forward',
}

/** A player with no position has no line: they count as outfield, of no line in particular. */
export function lineOf(position: Position): Line
export function lineOf(position: Position | undefined): Line | undefined
export function lineOf(position: Position | undefined): Line | undefined {
  return position === undefined ? undefined : lines[position]
}

/** How many other positions a player may list besides the main one. */
export const otherPositionLimit = 3

/** What a player is set to when nobody said more than whether they keep goal. */
export function defaultPosition(goalkeeper: boolean): Position {
  return goalkeeper ? 'goalkeeper' : 'centralMidfielder'
}

export const Foot = z.enum(['right', 'left', 'both'])
export type Foot = z.infer<typeof Foot>

/** 1 to 5, as stars. */
export const WeakFoot = z.number().int().min(1).max(5)
export type WeakFoot = z.infer<typeof WeakFoot>

/** A first or last name as the person writes it. */
export const PersonName = z.string().trim().min(1).max(40)

/** The name the group calls someone by, e.g. "Tatu". Absent: their full name (`displayName`). */
export const DisplayName = z.string().trim().min(1).max(24)

/** The letters and digits a person's code is made of: none that reads as another (no 0, O, 1 or I). */
export const playerCodeAlphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const playerCodeLength = 8

/**
 * The code a person hands to an organizer to be found (`people.ts`): short,
 * random, and replaced whenever they like, which ends the old one.
 */
export const PlayerCode = z
  .string()
  .regex(new RegExp(`^[${playerCodeAlphabet}]{${String(playerCodeLength)}}$`), 'A person code')
  .brand<'PlayerCode'>()
export type PlayerCode = z.infer<typeof PlayerCode>

/** How good a player is at tricks and moves, 1 to 5, as stars. */
export const SkillMoves = z.number().int().min(1).max(5)
export type SkillMoves = z.infer<typeof SkillMoves>

/** The club or team someone plays for outside the group, as they write it. */
export const ClubName = z.string().trim().min(1).max(40)

/** Whole centimetres and kilograms, within what an adult or teen player can be. */
export const HeightCm = z.number().int().min(120).max(230)
export const WeightKg = z.number().int().min(30).max(200)

/**
 * A birth date to the precision someone knows it, in ISO 8601: a year
 * (`2000`), a month (`2000-05`) or a day (`2000-05-12`). Most organizers
 * know only the year.
 */
export const BirthDate = z
  .string()
  .regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, 'A year, year-month or year-month-day')
  .refine((value) => {
    const { year, month, day } = birthDateParts(value)
    if (month === undefined) return true
    if (month < 1 || month > 12) return false
    return day === undefined || (day >= 1 && day <= daysInMonth(year, month))
  }, 'Not a real date')
export type BirthDate = z.infer<typeof BirthDate>

/** How much of a birth date is known. */
export type BirthDateParts = { year: number; month?: number; day?: number }

/** The parts of a birth date. A day is only known with its month. */
export function birthDateParts(value: string): BirthDateParts {
  const [year = 0, month, day] = value.split('-').map(Number)
  if (month === undefined) return { year }
  return day === undefined ? { year, month } : { year, month, day }
}

/** The birth date for these parts: only as precise as they are. */
export function birthDateOf(parts: BirthDateParts): BirthDate {
  const year = String(parts.year).padStart(4, '0')
  if (parts.month === undefined) return year
  const month = `${year}-${String(parts.month).padStart(2, '0')}`
  return parts.day === undefined ? month : `${month}-${String(parts.day).padStart(2, '0')}`
}

/** 28 to 31. `month` is 1 to 12. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export const Player = z.object({
  id: PlayerId,
  firstName: PersonName,
  /** Absent: not known, e.g. a guest added by their first name only. */
  lastName: PersonName.optional(),
  /** What the group calls them. Read through `displayName`. */
  nickname: z.string().min(1).optional(),
  /**
   * Where they mainly play. Absent: nobody said, and nothing is assumed: they
   * count as an outfield player of no line in particular.
   */
  position: Position.optional(),
  /**
   * The age band recorded for them: `teen` when they signed up under 18 or
   * were recorded as a minor, else `adult`. A record, not a rule: whether the
   * app treats someone as a minor is `isMinorOn` alone, and age is ignored
   * (C24.2). `withheld`, never stored, is a row served to a stranger
   * (`publicRows`), claiming neither.
   */
  ageBand: z.enum(['adult', 'teen', 'withheld']),
  /**
   * A minor's first day as an adult, as C20.10 recorded it for some rows.
   * Nothing writes it since age is ignored (C24.2); a row that has one keeps
   * it. It tells a birthday, so only the person reads it: everyone else gets
   * the row through `playerForOthers`.
   */
  adultFrom: LocalDate.optional(),
  /**
   * Optional, and personal data: read it through `shownAge`, never on public pages.
   * Others in a group read only its year and month (`playerAsRead`).
   */
  birthDate: BirthDate.optional(),
  country: CountryCode.optional(),
  /** The foot they prefer. */
  foot: Foot.optional(),
  /** How good the other foot is, 1 to 5. Not asked when they use both. */
  weakFoot: WeakFoot.optional(),
  /** Personal data like the birth date. */
  heightCm: HeightCm.optional(),
  weightKg: WeightKg.optional(),
  /** Where else they play. Read through `otherPositionsOf`: never the main position. */
  otherPositions: z.array(Position).max(otherPositionLimit).optional(),
  skillMoves: SkillMoves.optional(),
  club: ClubName.optional(),
  /** How to reach them, each channel shown to whom they chose. Read through `visibleContact`. */
  contact: PlayerContact.optional(),
  /** Their picture, a square `Photo`. Read through `shownPhoto`: a minor's is never shown. */
  photo: PhotoId.optional(),
  /**
   * What they give an organizer to be found by. Absent: they made none, and
   * nobody outside their groups finds them. Theirs alone to set
   * (`setPersonCode`); never a minor's. Read it only through `reachOf`.
   */
  code: PlayerCode.optional(),
  /*
   * Person and Player (docs/design/person-player.md): how one group sees and
   * records someone. Every stored Player has its group and standing from P3b
   * (`storedPlayerProblem`); a row without them was of the shape before P2,
   * one global player whose groups were its memberships, which P3c's row
   * upgrade folded and P3d's refuses. Served, they may be absent: a reader outside the
   * group does not get its standing (`playersAsRead`), and a stranger gets a
   * name only (`publicRows`). Lazy: `attributes.ts`, `playstyle.ts` and
   * `group.ts` reach this module, so their schemas are not built when it is.
   */
  /** The one group this Player belongs to, for good. */
  groupId: GroupId.optional(),
  /** The Person behind it, while linked. Linking and unlinking change only this and `linkedAt`. */
  personId: PersonId.optional(),
  /**
   * When the link was made: an organizer may unlink only within 30 days of it
   * (docs/design/person-player.md, section 2.3). Every link P2 makes sets
   * it, a Player made for its Person included. Absent on a linked Player:
   * linked by the row upgrade, older than any window an organizer has.
   */
  linkedAt: Instant.optional(),
  /**
   * The Person this Player is linked to, held aside while that person's
   * request to be erased waits out its grace (`requestErasure`): to everyone
   * the Player reads as unlinked, and `cancelErasure` puts it back as
   * `personId`. The server's alone: every read rule leaves it out.
   */
  erasureHold: PersonId.optional(),
  /**
   * Forgotten by its group (`forgetPlayer`, C27.14 decision D): its name is
   * the neutral "Jogador N" with this N, numbered per group and fixed once
   * given, and nothing that says who they were is kept. History, money and
   * the group's opinions stay.
   */
  forgotten: z.number().int().positive().optional(),
  /** The membership it absorbed: old attribute changes, and P2's widened commands, name it. */
  membershipId: MembershipId.optional(),
  /** Member (with role and billing), visitor or left. */
  standing: PlayerStanding.optional(),
  /** The organizers' view of them in this group, as a membership held it. Never leaves the group. */
  attributes: z.lazy(() => Attributes).optional(),
  /** What the organizers say they are known for here. Never leaves the group. */
  playstyles: z.lazy(() => Playstyles).optional(),
})
export type Player = z.infer<typeof Player>

/**
 * Why a Player may not be stored, if it may not: from P3b every stored Player
 * says its group and standing (docs/design/person-player.md, section 6.3).
 * `undefined` when it may.
 */
export function storedPlayerProblem(player: Player): string | undefined {
  if (player.groupId === undefined) return `player ${player.id} has no group`
  if (player.standing === undefined) return `player ${player.id} has no standing`
  return undefined
}

/** Other positions, without the main one and without repeats, in the usual order. */
export function otherPositionsOf(
  player: Pick<Player, 'position' | 'otherPositions'>,
): readonly Position[] {
  const listed = new Set(player.otherPositions ?? [])
  return Position.options.filter((position) => position !== player.position && listed.has(position))
}

/** Every position someone plays, the main one first: none at all when nobody said. */
export function playedPositions(
  player: Pick<Player, 'position' | 'otherPositions'>,
): readonly Position[] {
  const others = otherPositionsOf(player)
  return player.position === undefined ? others : [player.position, ...others]
}

/**
 * How someone plays, as far as it can be said of someone else too: what
 * starting a new player from them copies. Never who they are: names, photo,
 * birth date, height, weight, country, club and contact stay theirs.
 */
export type PlayingProfile = Pick<
  Player,
  'position' | 'otherPositions' | 'foot' | 'weakFoot' | 'skillMoves'
>

export function playingProfileOf(player: PlayingProfile): PlayingProfile {
  const others = otherPositionsOf(player)
  return {
    ...(player.position === undefined ? {} : { position: player.position }),
    ...(others.length === 0 ? {} : { otherPositions: [...others] }),
    ...(player.foot === undefined ? {} : { foot: player.foot }),
    ...(player.weakFoot === undefined || player.foot === 'both'
      ? {}
      : { weakFoot: player.weakFoot }),
    ...(player.skillMoves === undefined ? {} : { skillMoves: player.skillMoves }),
  }
}

/** Pitch order, from the goal out; a player with no position goes after every position. */
export function positionRank(position: Position | undefined): number {
  return position === undefined ? Position.options.length : Position.options.indexOf(position)
}

/**
 * Whole years on a day. A date has no timezone, so the instant's UTC date is
 * used. When only the year or the month is known, the birthday is taken as the
 * last day it could be: the age is never more than it really is, so nobody is
 * taken for an adult too early.
 */
export function ageOn(birthDate: string, at: Instant): number {
  const { year, month = 12, day = daysInMonth(year, month) } = birthDateParts(birthDate)
  const now = new Date(at)
  const beforeBirthday =
    now.getUTCMonth() + 1 < month || (now.getUTCMonth() + 1 === month && now.getUTCDate() < day)
  return now.getUTCFullYear() - year - (beforeBirthday ? 1 : 0)
}

/** The age others may see: none when the birth date is not known, nor for a minor (`isMinorOn`). */
export function shownAge(
  player: Pick<Player, 'birthDate' | 'ageBand' | 'adultFrom'>,
  at: Instant,
): number | null {
  if (player.birthDate === undefined || isMinorOn(player, at)) return null
  return ageOn(player.birthDate, at)
}

/** From this age someone is an adult; younger, recorded as a minor (`ageBand` `teen`). */
export const adultAge = 18

/**
 * A player's row as anyone but themself reads it: without `adultFrom`, which
 * tells their birthday. The API hands every list of players through this.
 */
export function playerForOthers(player: Player): Player {
  if (player.adultFrom === undefined) return player
  const rest = { ...player }
  delete rest.adultFrom
  return rest
}

/**
 * The age band a birth date someone gives for themself at sign-up records:
 * `adult` from 18, else `teen`, at any age (age is ignored, C24.2), or a date
 * that cannot be anyone's (`implausible`: ahead of `at`, or over 110 years
 * back). The whole date is asked: a year alone cannot tell 17 from 18.
 */
export function signUpAgeOf(birthDate: BirthDate, at: Instant): 'adult' | 'teen' | 'implausible' {
  if (birthDateParts(birthDate).day === undefined) return 'implausible'
  if (birthDate > at.slice(0, 10)) return 'implausible'
  const age = ageOn(birthDate, at)
  if (age > 110) return 'implausible'
  return age >= adultAge ? 'adult' : 'teen'
}

type Named = Pick<Player, 'firstName' | 'lastName'>

/** First and last name together, as on a team sheet. Someone looked up and missing has none. */
export function fullName(player: Named): string
export function fullName(player: Named | undefined): string | undefined
export function fullName(player: Named | undefined): string | undefined {
  if (player === undefined) return undefined
  return player.lastName === undefined ? player.firstName : `${player.firstName} ${player.lastName}`
}

/** The name to show: what the group calls them, else their full name. */
export function displayName(player: Pick<Player, 'firstName' | 'lastName' | 'nickname'>): string {
  return player.nickname ?? fullName(player)
}

/** Portuguese name particles: "Maria da Silva" is MS, not MD. */
const particles = new Set(['da', 'das', 'de', 'do', 'dos', 'e', 'di', 'du', 'van', 'von'])

/**
 * Up to two initials, for generated avatars: the first and last real words.
 * Anything in brackets is an aside ("Xisto Pipoca (Bigode)" is XP), and
 * punctuation never becomes an initial.
 */
export function initials(name: string): string {
  const words = name
    .replace(/[([{].*?[)\]}]/gu, ' ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
  const named = words.filter((word, index) => index === 0 || !particles.has(word.toLowerCase()))
  const first = named[0]?.[0] ?? ''
  const last = named.length > 1 ? (named[named.length - 1]?.[0] ?? '') : ''
  return (first + last).toLocaleUpperCase('pt-BR')
}

/**
 * Whether a Player as served is a guest's: nobody stands behind it (no
 * Person, P3c). A card that withholds who they are (`ageBand` `withheld`:
 * a stranger's card, a group's view of someone linked) names no Person
 * either, and is never read as a guest's.
 */
export function isGuest(player: Pick<Player, 'personId' | 'ageBand'>): boolean {
  return player.personId === undefined && player.ageBand !== 'withheld'
}

/**
 * What someone is, as opposed to how they play: while a Player is a
 * person's (`identityIsPersons`), these are its Person's alone, and a group's
 * edit that sets any of them is refused. The rest (what the group calls them,
 * how they play) stays the group's to edit.
 */
export const whoSomeoneIs = [
  'firstName',
  'lastName',
  'birthDate',
  'country',
  'heightCm',
  'weightKg',
  'club',
  'photo',
] as const

export type IdentityTrait = (typeof whoSomeoneIs)[number]

/**
 * Whether who this Player is belongs to a person: linked, or held aside
 * while their erasure waits. A reader never gets `erasureHold`, so to a
 * screen this is "linked".
 */
export function identityIsPersons(player: Pick<Player, 'personId' | 'erasureHold'>): boolean {
  return player.personId !== undefined || player.erasureHold !== undefined
}
