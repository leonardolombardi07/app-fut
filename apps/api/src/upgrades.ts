import {
  defaultTimeZone,
  resourceNames,
  sessionTimesOf,
  storedPlayerProblem,
  timingOfTimes,
  type Membership,
  type Player,
  type Poll,
  type ResourceName,
  type Session,
} from '@repo/domain'
import { planFold, planSettle, storeOveralls, type Db } from '@repo/mocks'

/*
 * Row upgrades (docs/backend.md, "Migrations and rollback", rule 3): filling a
 * new field in old rows, or reshaping them. Never a script that edits
 * `store_rows` behind the store: an upgrade is a function run through the
 * store's write path (`runUpgrades` in `store.ts`), so it takes the write lock,
 * gets a `seq` and lands in the change feed, and warm instances and open
 * browsers learn of it.
 *
 * An upgrade is code of the release that ships it, so it runs after that
 * release is deployed: `node scripts/migrate.mjs upgrade` asks the running
 * build (`POST /api/admin/upgrades`). Each runs once, recorded by name in
 * `store_upgrades` in the same transaction as its rows, and is still written
 * to be run twice without harm. `/api/health` lists the ones not yet run.
 *
 * To add one: append to `upgrades` (never reorder, rename or remove an entry
 * that has shipped) and name it `<yyyymmdd>_<what>`. `run` changes rows with
 * `db.put` (or drops one with `db.remove`, a tombstone the feed carries like
 * any write) and returns the resources it touched. It belongs to the release
 * that starts writing a field (the one that raises `rowShape.writes`), never
 * to the one that only learns it.
 *
 *   {
 *     name: '20270115_competition_slug',
 *     run(db) {
 *       for (const row of db.rows('competitions')) {
 *         if (row.slug === undefined) db.put('competitions', { ...row, slug: slugOf(row.name) })
 *       }
 *       return ['competitions']
 *     },
 *   }
 */

export type Upgrade = {
  /** Unique, and never changed once shipped: it is the record that the upgrade ran. */
  name: string
  /** Change rows through `db`; return the resources touched, for the change feed. */
  run: (db: Db) => readonly ResourceName[]
}

export const upgrades: readonly Upgrade[] = [
  {
    /*
     * C20.4: the release before stored a billing nobody set as `dropIn` and
     * offered no way to mark drop-in on purpose, so every stored `dropIn` is
     * one nobody set. A second run finds none left.
     */
    name: '20261209_billing_unset',
    run(db) {
      for (const row of db.rows('memberships')) {
        if (row.billing === 'dropIn') {
          const next: Membership = { ...row, billing: 'unset' }
          db.put('memberships', next)
        }
      }
      return ['memberships']
    },
  },
  {
    /*
     * C23.6: until this release `verifyIdentity` passed at once on the real
     * API, so no stored "identity verified" was ever checked by anyone. The
     * flag goes back to false (the account stays claimed); the release that
     * ships this refuses the command (`simulated`). Count them first with
     * `backend.mjs simulated`. A second run finds none left.
     */
    name: '20261210_identity_unverified',
    run(db) {
      for (const row of db.rows('players')) {
        if (row.account?.kind === 'claimed' && row.account.identityVerified) {
          const next: Player = { ...row, account: { kind: 'claimed', identityVerified: false } }
          db.put('players', next)
        }
      }
      return ['players']
    },
  },
  {
    /*
     * C24.15, Person and Player P2 (docs/design/person-player.md, section 6.2):
     * each account holder becomes a Person with their player's id; each
     * membership folds into its Player, which says its group; an account
     * holder in a second group gets a Player there (`<id>~<group>`), with
     * that group's rows re-pointed. Planned whole before anything is written:
     * anything the rule cannot resolve throws, and the transaction writes
     * nothing. Rows P1 wrote after it (a rollback) are folded by the second
     * entry below.
     */
    name: '20261211_person_player',
    run: fold,
  },
  {
    /*
     * C24.16, Person and Player P3a: the same fold again, for what P1 wrote
     * while P2 was out (membership rows, a member removed into the archive,
     * personal values on an account's own Player): a recorded upgrade never
     * runs twice, so the second run is an entry of its own. With nothing of
     * P1's in the store it writes no row. After it, nothing in the store is of
     * the old shape, which the removals of P3b rest on.
     */
    name: '20261211_person_player_second',
    run: fold,
  },
  {
    /*
     * C25.4: a day is a start and a duration. The four times of the release
     * before become the pair as the owner ruled (2026-12-11): the real start
     * when it was recorded, else the planned one, and the length of that same
     * pair; a pair with no end, or one no day may last (`SessionMinutes`),
     * leaves the duration unsaid. Only rows still holding one of the four
     * change, so a second run finds none left.
     */
    name: '20261211_session_duration',
    run(db) {
      for (const row of db.rows('sessions')) {
        if (row.endsAt === undefined && row.startedAt === undefined && row.endedAt === undefined) {
          continue
        }
        const timing = timingOfTimes(sessionTimesOf(row))
        const next: Session = { ...row, startsAt: timing.startsAt }
        delete next.endsAt
        delete next.startedAt
        delete next.endedAt
        delete next.durationMinutes
        const durationMinutes = timing.durationMinutes ?? row.durationMinutes
        if (durationMinutes !== undefined) next.durationMinutes = durationMinutes
        db.put('sessions', next)
      }
      return ['sessions']
    },
  },
  {
    /*
     * C25.15: until this release nothing closed a poll, so every real day's
     * poll is still open and its votes count nowhere. The owner ruled
     * (2026-12-11) that those left open close at release, counting the votes
     * they hold: every open poll of a finished day closes, whatever its
     * deadline, its votes as they are. A day not finished keeps its poll open.
     * The writes move each day's history, so the crowns and the best of each
     * day reach the answers counted from it. A second run finds none left.
     */
    name: '20261211_polls_closed',
    run(db) {
      for (const poll of db.rows('polls')) {
        if (poll.status !== 'open') continue
        if (db.get('sessions', poll.sessionId)?.status !== 'finished') continue
        const next: Poll = { ...poll, status: 'closed' }
        db.put('polls', next)
      }
      return ['polls']
    },
  },
  {
    /*
     * C25.3, "One scale" (docs/architecture.md): the overall is stored, one
     * number per player whatever the position. Each player's is stored as
     * what their groups add up to at their position today, so nothing
     * visibly changes; after the fold above, on the Players. A stored one is
     * kept, so a second run changes nothing.
     */
    name: '20261211_stored_overall',
    run: storeOveralls,
  },
  {
    /*
     * C25.14: a group keeps its days in its own time zone. Every group stored
     * before had none, and was read in Sao Paulo's: it now says so, which
     * changes nothing a reader sees. A group that has one keeps it, so a
     * second run finds none left.
     */
    name: '20261211_group_time_zone',
    run(db) {
      for (const row of db.rows('groups')) {
        if (row.timeZone !== undefined) continue
        db.put('groups', { ...row, timeZone: defaultTimeZone })
      }
      return ['groups']
    },
  },
  {
    /*
     * C24.16, Person and Player P3b: from this release nothing reads a
     * membership row, the archive or a Player without its group and standing
     * (docs/design/person-player.md, section 6.3). Anything of the old shape
     * left is folded once more. An account holder in no group keeps their
     * Person, and the groupless Player P2 left beside it is dropped when
     * nothing names it (`planSettle`). A Player still without either stops
     * the release before it is promoted, writing nothing. With the second
     * fold recorded it finds nothing and writes no row.
     */
    name: '20261212_person_player_settled',
    run(db) {
      const touched = fold(db)
      const settle = planSettle(db)
      if (settle.problems.length > 0) {
        throw new Error(
          `Person and Player: players without a group remain, writing nothing: ${settle.problems.join('; ')}`,
        )
      }
      for (const id of settle.drop) db.remove('players', id)
      const problems = db.rows('players').flatMap((player) => storedPlayerProblem(player) ?? [])
      if (problems.length > 0) {
        throw new Error(
          `Person and Player: players of the old shape remain, writing nothing: ${problems.join('; ')}`,
        )
      }
      return touched
    },
  },
]

/** Plan the whole fold, then write it; refuse whole on what the rule cannot resolve. */
function fold(db: Db): readonly ResourceName[] {
  const plan = planFold(db)
  if (plan.problems.length > 0) {
    throw new Error(
      `Person and Player: the fold stops, writing nothing: ${plan.problems.join('; ')}`,
    )
  }
  plan.apply()
  return resourceNames
}
