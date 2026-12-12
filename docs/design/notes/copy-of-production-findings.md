# Copy of production: findings

What the owner (and the copy workflow) found while trying a candidate on a copy of production.
Screens and behaviours only: no names, addresses or ids of real people.

## Candidate 75a026f2, run of 2026-12-12 (first real run of `copy.yml`)

### 1. The web build serves a worker's source map (blocks the copy and the release)

- **Where**: `copy.yml`, step "The web build holds nothing of the prototype"
  (`scripts/prototype-left-out.mjs`).
- **What happened**: the scan refused the web build: `static/assets/opfs-worker-<hash>.js` names a
  source map (`sourceMappingURL`).
- **Expected**: every browser script built with hidden maps (`apps/web/vite/source-maps.ts`), so no
  served script names a map.
- **Likely cause**: the plugin sets `sourcemap: 'hidden'` for the `client` environment only; a Web
  Worker is bundled on its own and keeps the visible comment. The plugin moves the `.map` file away,
  but the comment stays in the served worker.
- **Why it matters beyond the copy**: `release.yml` runs the same scan after "Migrate production"
  and "Promote the API". The release would stop there with the store closed.
- **Before it**: everything passed, including both hops on the copy with the invariants kept, the
  API copy's protection, its own tokens and the mail fence.
- **Left behind**: nothing. The failure step removed the API copy's deployments; the web was never
  deployed and no address was set. The label's removal ran the teardown, which deleted the Neon
  branch (0 deployments left to remove, no alias).
- **Status**: sent to the coordinator for a fix and a new pin. The owner's tour of the app waits for
  a copy that passes.
