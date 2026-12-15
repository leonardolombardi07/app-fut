import { z } from 'zod'
import { ErasureRequest } from './erasure'
import { PersonId } from './ids'
import { Player } from './player'

/**
 * Who someone is, the same in every group, made by the person when they sign
 * up and edited only by them (docs/design/person-player.md, section 2.1).
 * Only someone with an account has one. It holds who they are (names, face,
 * birth, nationality, body, club), how they say they play (the defaults a
 * group's Player may override), how to reach them, their code, and their
 * account's standing; nothing any group said about them.
 *
 * Learned in P1, written from P2 (the row upgrade gives each account holder
 * one, with their player id as its id). Read through `@repo/mocks`
 * `standing.ts`, never field by field.
 */
export const Person = Player.omit({
  id: true,
  groupId: true,
  personId: true,
  linkedAt: true,
  membershipId: true,
  standing: true,
  attributes: true,
  playstyles: true,
  erasureHold: true,
}).extend({
  id: PersonId,
  /** Document plus liveness check passed. The result only, never the document. */
  identityVerified: z.boolean(),
  /** Their request to be erased, while it waits out its grace. The person's alone to read. */
  erasure: ErasureRequest.optional(),
})
export type Person = z.infer<typeof Person>

/**
 * Whether someone has an account and has verified who they are, as every rule
 * reads it (P3c): their Person's, never a Player's own `account`. A Player with
 * no Person behind it is a group's record of a guest.
 */
export type AccountFacts = { claimed: boolean; identityVerified: boolean }

export function accountFactsOf(person: Pick<Person, 'identityVerified'> | undefined): AccountFacts {
  return { claimed: person !== undefined, identityVerified: person?.identityVerified === true }
}

/**
 * A trait a Person holds that a group's record of someone may also hold: what
 * linking offers to complete the Person with (design section 2.3) and what an
 * organizer may copy when starting a Player from another group's (section
 * 3.10). Never contact, code or the account: they are the person's alone.
 */
export const PersonTrait = z.enum([
  'firstName',
  'lastName',
  'nickname',
  'photo',
  'birthDate',
  'country',
  'heightCm',
  'weightKg',
  'club',
  'position',
  'otherPositions',
  'foot',
  'weakFoot',
  'skillMoves',
])
export type PersonTrait = z.infer<typeof PersonTrait>

/**
 * What starting a Player from another group's may copy: their record, and the
 * group's view if asked. Never the photo: a picture is uploaded for one Player
 * and read by its group.
 */
export const CopiedPart = z.enum([
  ...PersonTrait.exclude(['photo']).options,
  'attributes',
  'playstyles',
])
export type CopiedPart = z.infer<typeof CopiedPart>

/** How long after a link an organizer may still undo it (design section 2.3). */
export const organizerUnlinkDays = 30
