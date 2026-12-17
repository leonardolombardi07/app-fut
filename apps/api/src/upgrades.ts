import {
  defaultTimeZone,
  type Instant,
  storedPlayerProblem,
  type Match,
  type Poll,
  type ResourceName,
} from '@repo/domain'
import {
  applicantsToPeople,
  applicationsToRows,
  availabilitiesToPeople,
  ballotsToRows,
  photoUploadersToPeople,
  startOrganizerLogs,
  storeOveralls,
  type Db,
} from '@repo/rules'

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

/** What an upgrade may need that the store's rows do not hold, read just before it runs. */
export type UpgradeFacts = {
  /**
   * Every Person erased so far, as the API's log of `erasePerson` commands
   * names them: someone erased with no Player in any group leaves no row and
   * no line of links behind.
   */
  erased: ReadonlySet<string>
}

export type Upgrade = {
  /** Unique, and never changed once shipped: it is the record that the upgrade ran. */
  name: string
  /**
   * Change rows through `db`; return the resources touched, for the change
   * feed. `at` is when it runs, for an upgrade that records a moment.
   */
  run: (db: Db, at: Instant, facts: UpgradeFacts) => readonly ResourceName[]
}

export const upgrades: readonly Upgrade[] = [
  {
    /*
     * C20.4: the release before stored a billing nobody set as `dropIn` and
     * offered no way to mark drop-in on purpose, so every stored `dropIn` is
     * one nobody set. A second run finds none left.
     */
    name: '20261209_billing_unset',
    /* Its table went with P3d: what it changed lives on the Players now. */
    run: shapeOfP3d,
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
    /* Its field went with P3d: a verified identity is a Person's alone. */
    run: shapeOfP3d,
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
    /* The fold went with P3d, with the tables it read. */
    run: shapeOfP3d,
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
    run: shapeOfP3d,
  },
  {
    /*
     * C25.4: a day is a start and a duration. The four times of the release
     * before became the pair as the owner ruled (2026-12-11). The fold went
     * with C30.18, when the contract stopped knowing the three old times: a
     * store that has not run it is refused, writing nothing.
     */
    name: '20261211_session_duration',
    run: sessionTimesFolded,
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
    run: shapeOfP3d,
  },
  {
    /*
     * C27.1: from this release `startMatch` gives a championship game started
     * with no date, or postponed, its start as its date. A game started before
     * it, live or finished, gets the same: its start as its date when it has
     * none, and no postponement. A game not started, or with no recorded
     * start (a W.O.), stays as it is, and so does a discarded one, counted
     * nowhere. A second run finds none left.
     */
    name: '20261213_started_game_dated',
    run(db) {
      for (const row of db.rows('matches')) {
        const next = datedByStart(row)
        if (next !== undefined) db.put('matches', next)
      }
      return ['matches']
    },
  },
  {
    /*
     * C27.25, decision 68: the release that writes row shape 14 starts every
     * group's log of organizers at the moment it runs, with the organizers
     * each has then. A ranked vote closing after it counts with the line in
     * force at its close; one closed before, or whose deadline passed before
     * it, finds no line and keeps two voices, as it was counted (never
     * guessed). A deleted group starts one too, so a restore finds it
     * counted. A group with a log (created since this build serves) keeps
     * it, so a second run writes nothing; a cut run wrote nothing at all, as
     * an upgrade and its record are one transaction.
     */
    name: '20261215_organizer_logs',
    run(db, at) {
      startOrganizerLogs(db, () => at)
      return ['groups']
    },
  },
  {
    /*
     * C30.11: the release that writes row shape 16 opens every new poll with
     * its ballots as rows; this moves each poll that still stores an array
     * (`ballots`, or a best goal's `votes`) to one `ballots` row per voter and
     * stores the poll without it. Readers get the same ballots either way.
     * A voter id with a colon stops it before it writes (count them first,
     * the rehearsal's pre-check). A second run finds no array.
     */
    name: '20261217_ballot_rows',
    run: ballotsToRows,
  },
  {
    /*
     * C30.17: who uploaded a photo is the Person, as a copy always stored it.
     * An upload of a group's Player's face stored the uploader's Player in
     * the group, which a join could leave naming a Player that is gone. Each
     * such id becomes its Person: through the link, an erasure's hold, the
     * last link of a Player unlinked since, or the joins it went through. An
     * id that names nobody, or an erased person, stays as it is (count them
     * first, the rehearsal's pre-check). A second run finds nothing to map.
     */
    name: '20261218_photo_uploaders',
    run: photoUploadersToPeople,
  },
  {
    /*
     * C30.15, run by C30.12's write release just before its rows: every
     * applicant that is a Player with someone behind it is stored as that
     * Person, since a call is answered by a person, so no application row is
     * ever keyed by such a Player. A Person, a guest's Player with nobody
     * behind it and an erased person stay. It stops before it writes on an id
     * that names nobody and on two applicants of one call who would become
     * one Person (count both first, the rehearsal's pre-check). A second run
     * finds nothing to map.
     */
    name: '20261218_applicants_to_people',
    run: (db, _at, facts) => applicantsToPeople(db, facts.erased),
  },
  {
    /*
     * C30.12: the release that writes row shape 17 opens every new call with
     * its applications as rows; this moves each call that still stores an
     * array to one `callApplications` row per person and stores the call
     * without it. Readers get the same applications either way. An applicant
     * id with a colon, or one person twice on a call, stops it before it
     * writes. A second run finds no array.
     */
    name: '20261218_application_rows',
    run: applicationsToRows,
  },
  {
    /*
     * C30.15: the release that writes row shape 18 names a post's owner
     * `personId`; this stores every post again under it, and a post that
     * names a Player with someone behind it names that Person. A Person, a
     * guest's Player and an erased person stay. It stops before it writes on
     * an id that names nobody and on two open posts that would be one
     * Person's (count both first, the rehearsal's pre-check). A second run
     * writes nothing.
     */
    name: '20261219_availability_people',
    run: (db, at, facts) => availabilitiesToPeople(db, facts.erased, at),
  },
]

/** A started championship game as `startMatch` now leaves it, or `undefined` when it already is. */
function datedByStart(match: Match): Match | undefined {
  if (match.context.kind !== 'competition') return undefined
  if (match.status !== 'live' && match.status !== 'finished') return undefined
  if (match.startedAt === undefined) return undefined
  const postponed = match.context.postponed !== undefined
  if (match.scheduledAt !== undefined && !postponed) return undefined
  const context = { ...match.context }
  delete context.postponed
  return { ...match, context, scheduledAt: match.scheduledAt ?? match.startedAt }
}

/**
 * What an entry whose rows or field went with P3d does (docs/design/person-player.md,
 * section 6.3): nothing, on a store P3d may meet. P3d goes out only after
 * P3c, which ran each of them, and a fresh store has nothing to change. A store
 * that still holds a Player of the old shape (a copy from before P3b) is
 * refused, writing nothing: it is brought forward through P3c first.
 */
/** The times a day stored before C25.4, which a row read raw may still hold. */
const timesBeforeC254 = ['endsAt', 'startedAt', 'endedAt'] as const

/**
 * Refuses a store whose days still hold the times from before C25.4: the
 * contract no longer knows them, so writing such a row would drop them
 * unfolded. Rows reach an upgrade as stored (`rowAsRead`), with keys the
 * contract does not name.
 */
function sessionTimesFolded(db: Db): readonly ResourceName[] {
  const problems = db
    .rows('sessions')
    .filter((session) => timesBeforeC254.some((key) => Object.hasOwn(session, key)))
    .map((session) => `session ${session.id}`)
  if (problems.length > 0) {
    throw new Error(
      `Days of the shape before C25.4 remain, which this release cannot fold; bring the store forward through a release before C30.18, writing nothing: ${problems.join('; ')}`,
    )
  }
  return []
}

function shapeOfP3d(db: Db): readonly ResourceName[] {
  const problems = db.rows('players').flatMap((player) => storedPlayerProblem(player) ?? [])
  if (problems.length > 0) {
    throw new Error(
      `Person and Player: rows of the shape before P3b remain, which this release cannot fold; bring the store forward through P3c, writing nothing: ${problems.join('; ')}`,
    )
  }
  return []
}
