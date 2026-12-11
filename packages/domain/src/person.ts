import { z } from 'zod'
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
  account: true,
  groupId: true,
  personId: true,
  linkedAt: true,
  membershipId: true,
  standing: true,
  attributes: true,
  playstyles: true,
}).extend({
  id: PersonId,
  /** Document plus liveness check passed. The result only, never the document. */
  identityVerified: z.boolean(),
})
export type Person = z.infer<typeof Person>
