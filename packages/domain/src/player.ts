import { z } from 'zod'
import { PlayerContact } from './contact'
import { CountryCode } from './country'
import { LocalDate, PhotoId, PlayerId, type Instant } from './ids'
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
 * A Player is the person in the game. It can exist with no account at all
 * (a guest added by an admin or created from an invite link) and be claimed later.
 * `withheld` is never stored: it is how a row served to a stranger (a public
 * championship's page, `publicRows`) says the account is not theirs to know,
 * so it claims nothing: no account, no profile to claim, no trust.
 */
export const PlayerAccount = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('guest') }),
  z.object({
    kind: z.literal('claimed'),
    /** Document plus liveness check passed. We store the result, never the document. */
    identityVerified: z.boolean(),
  }),
  z.object({ kind: z.literal('withheld') }),
])
export type PlayerAccount = z.infer<typeof PlayerAccount>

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
  account: PlayerAccount,
  /**
   * A teen is never found or matched across groups, and their photo, age, height, weight
   * and code are never asked or shown. `teen` is what they were when registered: whether
   * they are a minor on a given day is `isMinorOn`, never this alone.
   * `withheld`, never stored, is a row served to a stranger (`publicRows`),
   * claiming neither: with no `adultFrom`, `isMinorOn` treats it as a minor.
   */
  ageBand: z.enum(['adult', 'teen', 'withheld']),
  /**
   * A minor's first day as an adult, derived from the birth date when they were
   * registered (`adultFromOf`); the birth date itself is not kept. From that day
   * on they are an adult everywhere, with nobody acting (`isMinorOn`). Absent on
   * a minor: they stay one. Private: only the person reads it; everyone else
   * gets the row through `playerForOthers`.
   */
  adultFrom: LocalDate.optional(),
  /** Optional, and personal data: read it through `shownAge`, never on public pages. */
  birthDate: BirthDate.optional(),
  country: CountryCode.optional(),
  /** The foot they prefer. */
  foot: Foot.optional(),
  /** How good the other foot is, 1 to 5. Not asked when they use both. */
  weakFoot: WeakFoot.optional(),
  /** Personal data like the birth date: not asked of a minor. */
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
   * (`setPlayerCode`); never a minor's. Read it only through `reachOf`.
   */
  code: PlayerCode.optional(),
})
export type Player = z.infer<typeof Player>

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

/** The age others may see. A minor's is never shown, whatever the birth date says. */
export function shownAge(
  player: Pick<Player, 'birthDate' | 'ageBand' | 'adultFrom'>,
  at: Instant,
): number | null {
  if (player.birthDate === undefined || isMinorOn(player, at)) return null
  const age = ageOn(player.birthDate, at)
  return age >= adultAge ? age : null
}

/** From this age someone is an adult; younger, a minor (`ageBand` `teen`). */
export const adultAge = 18

/**
 * The first day someone born then is an adult (`adultFrom`), read as `ageOn`
 * reads a birth date: a year or a month alone is taken at its last possible
 * day, so nobody is an adult early, and the 29th of February turns 18 on the
 * 1st of March of a common year.
 */
export function adultFromOf(birthDate: BirthDate): LocalDate {
  const { year, month = 12, day = daysInMonth(year, month) } = birthDateParts(birthDate)
  const adultYear = year + adultAge
  const leapDay = day > daysInMonth(adultYear, month)
  return LocalDate.parse(
    birthDateOf(
      leapDay ? { year: adultYear, month: month + 1, day: 1 } : { year: adultYear, month, day },
    ),
  )
}

/**
 * A player's row as anyone but themself reads it on the day of `at`: without
 * `adultFrom`, which tells their birthday, and with `ageBand` already answered
 * for that day, so the reader's `isMinorOn` agrees with the row's own. The API
 * hands every list of players through this.
 */
export function playerForOthers(player: Player, at: Instant): Player {
  if (player.adultFrom === undefined) return player
  const rest = { ...player }
  delete rest.adultFrom
  return { ...rest, ageBand: isMinorOn(player, at) ? 'teen' : 'adult' }
}

/**
 * The youngest age at which someone signs up alone. A child's data needs a
 * parent's consent (LGPD, art. 14), which signing up cannot give, and the
 * domain has no band for a child.
 */
export const youngestSignUpAge = 12

/**
 * What a birth date someone gives for themself at sign-up makes of them: an
 * adult, a minor (`teen`), too young to sign up alone (`child`), or a date
 * that cannot be anyone's (`implausible`: ahead of `at`, or over 110 years
 * back). The whole date is asked: a year alone cannot tell 17 from 18.
 */
export function signUpAgeOf(
  birthDate: BirthDate,
  at: Instant,
): 'adult' | 'teen' | 'child' | 'implausible' {
  if (birthDateParts(birthDate).day === undefined) return 'implausible'
  if (birthDate > at.slice(0, 10)) return 'implausible'
  const age = ageOn(birthDate, at)
  if (age > 110) return 'implausible'
  if (age >= adultAge) return 'adult'
  return age >= youngestSignUpAge ? 'teen' : 'child'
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
