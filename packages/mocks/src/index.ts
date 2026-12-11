/*
 * The mock server and its seed scenario.
 * Storage and auth in this package are deliberately crude and are NOT a reference
 * for the real backend. See docs/architecture.md section 10.
 */
export * from './backend'
export * from './db'
export { visibleRows } from './deletions'
export { derivedPlayerId, planFold, type FoldPlan } from './fold'
export { storeOveralls } from './stored-overall'
export { linkedPlayers, shownPlayer, shownView } from './person-player'
export * from './http'
export * from './ids'
export { answerQuery, type QueryResponse } from './queries'
export { seedPhotoPath } from './macacos/seed'
export { seedMediaPath } from './media-seed'
export * from './seed'
export {
  actorFrom,
  listedRows,
  asksActor,
  membershipsOf,
  playerIn,
  playersOf,
  readerOf,
  standingIn,
  visibleMembershipsOf,
  type Actor,
} from './standing'
