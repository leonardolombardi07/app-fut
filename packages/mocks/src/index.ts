/*
 * The mock server and its seed scenario.
 * Storage and auth in this package are deliberately crude and are NOT a reference
 * for the real backend. See docs/architecture.md section 10.
 */
export * from './backend'
export * from './db'
export { visibleRows } from './deletions'
export { storeOveralls } from './stored-overall'
export { linkedPlayers, shownPlayer, shownView } from './person-player'
export * from './http'
export * from './ids'
export { closeDuePolls, closeReads, duePollIds, hasDuePolls, type PollScope } from './poll-close'
export { ballotsToRows } from './ballots'
export { answerQuery, linkOfferOf, type QueryResponse } from './queries'
export { seedPhotoPath } from './macacos/seed'
export { seedMediaPath } from './media-seed'
export * from './seed'
export {
  actorFrom,
  listedRows,
  asksActor,
  inCharge,
  membershipsOf,
  playerIn,
  playersOf,
  readerOf,
  standingIn,
  visibleMembershipsOf,
  type Actor,
} from './standing'
export {
  answerQueryBySubject,
  contentTagged,
  isTaggedQuery,
  queryReads,
  type TaggedQueryResponse,
} from './query-subjects'
export {
  answerHistoryPage,
  answerSubjects,
  createSubjectLog,
  foldingBallots,
  historyAt,
  lookupIn,
  mockSubjectReader,
  mockSubjectSource,
  subjectReader,
  subjectWrites,
  wroteFor,
  wroteForEach,
  wroteOf,
  type GroupStanding,
  type HistoryPageAnswer,
  type SubjectChange,
  type SubjectContext,
  type SubjectLog,
  type SubjectReader,
  type SubjectSource,
  type WroteUncut,
  type WrittenRow,
} from './subjects'
export { hiddenOf, isHidden, type Hidden } from './deletions'
export { ownRows, type OwnGroup, type OwnRows, type OwnRowsBy } from './own-data'
export * from './scoped-run'
export * from './rows-db'
export { memoryProbes } from './memory-probes'
export { memoryFacts } from './memory-facts'
export { feedScopes, mayReadFile, visibleTo } from './list-as-read'
export { rowOwners, scopeOfRow, sessionOfRow, type RowLookup, type RowOwner } from './row-scope'
export { noteOrganizers, organizersOf, startOrganizerLogs, voicesOfGroupAt } from './organizers'
