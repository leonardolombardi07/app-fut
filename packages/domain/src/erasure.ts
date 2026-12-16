import { z } from 'zod'
import {
  AttachmentId,
  ErasureId,
  GroupId,
  GroupInvitationId,
  Instant,
  MediaFileId,
  PhotoId,
  PlayerId,
} from './ids'
import { MediaFileOwner } from './media'
import { type ResourceName } from './contract'
import { Player, PlayerCode } from './player'
import { type PlayerLink } from './player-link'

/*
 * A person asks to have their data erased (C27.14, docs/design/notes/erasure.md;
 * the owner's decision 65 of 2026-12-13). The request is asked for in the app
 * with a fresh sign-in, and waits out a grace: at once the person is signed
 * out everywhere and hidden (their Players read as unlinked, nobody finds
 * them by their code); signing in again within the grace cancels it, with
 * everything as it was; only past it does the irreversible part run.
 */

/** Days a request waits before the irreversible part may run (decision 65 A). */
export const erasureGraceDays = 7

/** How recent a sign-in must be to ask: a session left open on someone else's phone is not enough (65 B). */
export const freshSignInMinutes = 10

/** A request while it waits: kept on the Person, the person's alone to read. */
export const ErasureRequest = z.object({
  id: ErasureId,
  askedAt: Instant,
  /** From when the irreversible part may run: `askedAt` and the grace. */
  dueAt: Instant,
  /** Their code, held aside: nobody finds them by it while it waits, and a cancel gives it back. */
  code: PlayerCode.optional(),
  /**
   * The invitations that asked them, withdrawn by the request: a group sees
   * nobody waits on someone on their way out, by every read alike (the
   * invitation and the card it carries, C27.16). A cancel asks again.
   */
  invitations: z.array(GroupInvitationId).max(500).optional(),
})
export type ErasureRequest = z.infer<typeof ErasureRequest>

const dayMs = 24 * 60 * 60 * 1000
const minuteMs = 60 * 1000

/** When a request asked at `askedAt` may be carried out. */
export function erasureDueAt(askedAt: Instant): Instant {
  return Instant.parse(new Date(Date.parse(askedAt) + erasureGraceDays * dayMs).toISOString())
}

/**
 * Whether a session that signed in at `signedInAt` may ask now. Sessions are
 * never extended, so a session's start is when its person last proved who
 * they are. A start a little ahead of the clock (another server's) counts.
 */
export function mayAskErasure(signedInAt: Instant, now: Instant): boolean {
  const age = Date.parse(now) - Date.parse(signedInAt)
  return age >= -minuteMs && age <= freshSignInMinutes * minuteMs
}

/** An organizer of a group, as the rule below needs it. */
export type OrganizerFact = { groupId: string; playerId: string }

/**
 * The groups that would be left with nobody in charge if this person left:
 * every organizer there is one of their own Players (`selves`). They hand
 * each over or delete it before asking (decision 65 C), sorted.
 */
export function soleOrganizerGroups(
  selves: ReadonlySet<string>,
  organizers: readonly OrganizerFact[],
): string[] {
  const theirs = new Set<string>()
  const others = new Set<string>()
  for (const organizer of organizers) {
    if (selves.has(organizer.playerId)) theirs.add(organizer.groupId)
    else others.add(organizer.groupId)
  }
  return [...theirs].filter((group) => !others.has(group)).sort()
}

/**
 * The command id of a request's erasure, from the request's own id: the job
 * that runs it may stop anywhere and run again, and the store applies one id
 * once, so a request is never erased twice.
 */
export function erasureCommandId(erasureId: ErasureId): string {
  return `erasure:${erasureId}`
}

/** Days the organizers of a group are told that an account linked to one of its players was erased. */
export const erasureNoticeDays = 30

/** An upload of the erased person's that no row uses, and where it is kept (its scope). */
export const ErasedUpload = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('photo'), id: PhotoId, playerId: PlayerId }),
  z.object({ kind: z.literal('attachment'), id: AttachmentId, groupId: GroupId }),
  z.object({ kind: z.literal('mediaFile'), id: MediaFileId, owner: MediaFileOwner }),
])
export type ErasedUpload = z.infer<typeof ErasedUpload>

/**
 * Where a row that uses an upload is: a face on a Player or a Person; a
 * receipt on a money row; a picture in media, a group's, a day's, a
 * championship's or a venue's look.
 */
export const uploadUsers = {
  photo: ['players', 'people'],
  attachment: ['ledger'],
  mediaFile: ['media', 'mediaNotes', 'groups', 'sessions', 'competitions', 'venues', 'venueMedia'],
} as const satisfies Record<ErasedUpload['kind'], readonly ResourceName[]>

/** Whether a row other than the upload's own names it: what a group still uses stays (decision F). */
export function namesUpload(row: unknown, id: string): boolean {
  if (typeof row === 'string') return row === id
  if (Array.isArray(row)) return row.some((item) => namesUpload(item, id))
  if (typeof row === 'object' && row !== null) {
    return Object.values(row).some((value) => namesUpload(value, id))
  }
  return false
}

/** A value that keeps a required text field valid once what it said is gone. */
const erasedText = '-'

function withoutKeys(
  input: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input).filter(([key]) => !keys.includes(key)))
}

/** What the person said of themself in a profile edit: who they are, never how a game went. */
const aboutThemself = [
  'firstName',
  'lastName',
  'nickname',
  'birthDate',
  'country',
  'club',
  'heightCm',
  'weightKg',
  'photo',
] as const

/**
 * A command the person sent, as the log keeps it once they are erased: what
 * it said about them goes, its shape stays, so the log still parses and can
 * be sent again (a replay after a restore, then this erasure again, ends the
 * same). `undefined`: the command carries nothing about the person and stays
 * as it is. Only the person's own commands come here: what a group recorded
 * of its Players is the group's, and stays.
 */
export function erasedCommandInput(name: string, input: unknown): unknown {
  const parsed = z.record(z.string(), z.unknown()).safeParse(input)
  if (!parsed.success) return undefined
  const fields = parsed.data
  switch (name) {
    case 'updatePerson':
    case 'updatePlayer':
      return withoutKeys(fields, aboutThemself)
    case 'setPersonCode':
      return { ...fields, code: null }
    case 'setContact':
      return { ...fields, entry: null }
    case 'postAvailability':
      return { ...withoutKeys(fields, ['note']), area: erasedText }
    default:
      return undefined
  }
}

/**
 * Whether a group's organizers are still told that an account linked to one
 * of its Players was erased: within `erasureNoticeDays` of its line. The
 * notice says that much and never who (answer (f)).
 */
export function erasedRecently(lines: readonly PlayerLink[], at: Instant): boolean {
  const since = Date.parse(at) - erasureNoticeDays * dayMs
  return lines.some(
    (line) => line.kind === 'unlinked' && line.erased === true && Date.parse(line.at) >= since,
  )
}

/**
 * Whether this id was an erased person's: a link of theirs ended for good
 * under it. A Player that shares it (a profile from before Person and
 * Player) can no longer be claimed: a claim starts a Person with the
 * Player's id, which would give that id to someone else, and the daily run
 * would then take their account for the erased person's. The group offers
 * the Player instead. The handler, the API's claim links and the profile's
 * button all ask this.
 */
export function idErased(lines: readonly PlayerLink[], id: string): boolean {
  return lines.some(
    (line) => line.kind === 'unlinked' && line.erased === true && line.personId === id,
  )
}

/*
 * Forgetting a Player (C27.14 decision D, docs/design/notes/erasure.md
 * section 2.3): a guest with no Person, asked about by their family, by an
 * organizer or the operator. The group keeps the Player and everything it
 * did; who they were goes.
 */

/**
 * The name a forgotten Player keeps: neutral, and numbered so a day's lines
 * stay readable ("Jogador 7 marcou"). It is the Player's record, as a name
 * the group typed is, so every reader shows it without knowing of forgetting.
 */
export function forgottenName(number: number): string {
  return `Jogador ${String(number)}`
}

/**
 * The N the next forgotten Player of a group takes: one past the highest
 * given, never reused, a forgotten Player joined into another included
 * (its log line keeps the number).
 */
export function nextForgottenNumber(
  players: readonly Pick<Player, 'forgotten'>[],
  lines: readonly PlayerLink[],
): number {
  const given = [
    ...players.map((player) => player.forgotten ?? 0),
    ...lines.map((line) => (line.kind === 'joined' ? (line.mergedForgotten ?? 0) : 0)),
  ]
  return Math.max(0, ...given) + 1
}

/** What a forgotten Player keeps: what it does on the pitch, where it stands, the group's opinions. */
const keptWhenForgotten: ReadonlySet<string> = new Set([
  'id',
  'ageBand',
  'position',
  'otherPositions',
  'foot',
  'weakFoot',
  'skillMoves',
  'groupId',
  'membershipId',
  'standing',
  'attributes',
  'playstyles',
])

/**
 * The Player once forgotten: the label for its names, and nothing of its
 * names, nickname, photo, contact, birth, body, country, club or code.
 */
export function forgottenPlayer(player: Player, number: number): Player {
  const kept = Object.fromEntries(
    Object.entries(player).filter(([key]) => keptWhenForgotten.has(key)),
  )
  return Player.parse({ ...kept, firstName: forgottenName(number), forgotten: number })
}

/** What an entry of `addPlayers` may still say of a forgotten Player: never who they were. */
const addedAndKept: ReadonlySet<string> = new Set([
  'playerId',
  'membershipId',
  'position',
  'role',
  'otherPositions',
  'foot',
  'weakFoot',
  'skillMoves',
  'attributes',
  'playstyles',
  'billing',
  'from',
])

/**
 * A command in the log once its Player is forgotten: what it said of who
 * they were goes, its shape stays, so it still parses and replays (a replay
 * adds "Jogador N" and forgets it again, ending the same). `undefined`: the
 * command says nothing of that Player.
 */
export function forgottenCommandInput(
  name: string,
  input: unknown,
  playerId: string,
  number: number,
): unknown {
  const parsed = z.record(z.string(), z.unknown()).safeParse(input)
  if (!parsed.success) return undefined
  const fields = parsed.data
  if (name === 'updatePlayer') {
    return fields.playerId === playerId ? withoutKeys(fields, aboutThemself) : undefined
  }
  if (name !== 'addPlayers' || !Array.isArray(fields.players)) return undefined
  const entry = z.object({ playerId: z.string() }).loose()
  function theirs(row: unknown) {
    const parsed = entry.safeParse(row)
    return parsed.success && parsed.data.playerId === playerId ? parsed.data : undefined
  }
  if (!fields.players.some((row: unknown) => theirs(row) !== undefined)) return undefined
  const players: unknown[] = fields.players.map((row: unknown) => {
    const added = theirs(row)
    if (added === undefined) return row
    const kept = Object.fromEntries(Object.entries(added).filter(([key]) => addedAndKept.has(key)))
    return { ...kept, firstName: forgottenName(number) }
  })
  return { ...fields, players }
}
