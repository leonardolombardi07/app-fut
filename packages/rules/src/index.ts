/*
 * The API's rules, which the API runs and the prototype's mock runs too
 * (C22.8 part 2, the owner's decision 13 of 2026-12-12): one copy of every
 * rule that touches the store, so the two cannot drift. Pure like
 * `@repo/domain`: no framework, database, network or Node import.
 */
export * from './scope-guard'
export * from './probes'
export * from './facts'
export * from './store-shape'
export * from './backend'
export * from './db'
export { visibleRows } from './deletions'
export { storeOveralls } from './stored-overall'
export { linkedPlayers, shownPlayer, shownView } from './person-player'
export { closeDuePolls, closeReads, duePollIds, hasDuePolls, type PollScope } from './poll-close'
export { ballotsToRows } from './ballots'
export { photoUploadersToPeople } from './photo-uploaders'
export { applicantsToPeople, applicationsToRows, heldCalls } from './call-applications'
export { availabilitiesToPeople } from './availability-people'
export { answerQuery, linkOfferOf, type QueryResponse } from './queries'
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
  foldingRows,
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
