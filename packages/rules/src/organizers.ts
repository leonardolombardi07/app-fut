import {
  membershipOfPlayer,
  voicesAt,
  voicesOf,
  type Group,
  type Instant,
  type Voices,
} from '@repo/domain'
import { type Db } from './db'
import { inCharge } from './standing'

/*
 * How many organizers each group has had (decision 68, C27.24): a ranked
 * vote in a group of fewer than two has one voice, and a closed vote is
 * counted with the organizers its group had when it closed, never changed by
 * a role changed later. The number lives in the group's own log
 * (`Group.organizers`), a line each time it changes, written after every
 * command that wrote one of the group's Players (`noteOrganizers`, from
 * `run` in `backend.ts`): every way a role starts or ends goes through a
 * Player row, and a command that writes one holds its group. Row shape 14:
 * written only once the build writes it (`OpenAreas.voiceCount`).
 */

/** How many organizers a group has now: its members in charge (`inCharge`). */
export function organizersOf(db: Db, groupId: string): number {
  let count = 0
  for (const player of db.rows('players')) {
    if (player.groupId !== groupId) continue
    const membership = membershipOfPlayer(player)
    if (membership !== undefined && inCharge(db, membership)) count += 1
  }
  return count
}

/** The voices of a group's vote closed now, by its organizers now. */
export function voicesNow(db: Db, groupId: string): Voices {
  return voicesOf(organizersOf(db, groupId))
}

/**
 * Write a line in the group's log when its number of organizers is not the
 * last one there. A group with no log yet gets its first line only when
 * `starts` (it was created by this command): an older one starts with the
 * upgrade (`startOrganizerLogs`), at one moment for every group, never at
 * whichever command next touches one of its Players. Whether it wrote.
 */
export function noteOrganizers(db: Db, groupId: string, at: Instant, starts: boolean): boolean {
  const group = db.get('groups', groupId)
  if (group === undefined) return false
  if (group.organizers === undefined && !starts) return false
  const count = organizersOf(db, groupId)
  if (group.organizers?.at(-1)?.count === count) return false
  db.put('groups', { ...group, organizers: [...(group.organizers ?? []), { at, count }] })
  return true
}

/**
 * Start the log of every group that has none, with its organizers now as of
 * `at(group)`: the upgrade of the release that starts writing the log
 * (`20261215_organizer_logs`), and the seed (which counts from each group's
 * creation). A group that has one is left, so a second run writes nothing.
 */
export function startOrganizerLogs(db: Db, at: (group: Group) => Instant): boolean {
  let wrote = false
  for (const group of db.rows('groups')) {
    /* A deleted group starts one too: its tombstone hides it, and a restore finds it counted. */
    if (group.organizers !== undefined) continue
    db.put('groups', {
      ...group,
      organizers: [{ at: at(group), count: organizersOf(db, group.id) }],
    })
    wrote = true
  }
  return wrote
}

/** The voices of a group's vote at `at`, by its log (`voicesAt`). */
export function voicesOfGroupAt(db: Db, groupId: string | undefined, at: Instant): Voices {
  return voicesAt(groupId === undefined ? undefined : db.get('groups', groupId)?.organizers, at)
}
