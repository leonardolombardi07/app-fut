import { type Membership, type Player, type ResourceName } from '@repo/domain'
import { type Db } from '@repo/mocks'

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
 * `db.put` and returns the resources it touched. It belongs to the release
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
        if (row.account.kind === 'claimed' && row.account.identityVerified) {
          const next: Player = { ...row, account: { kind: 'claimed', identityVerified: false } }
          db.put('players', next)
        }
      }
      return ['players']
    },
  },
]
