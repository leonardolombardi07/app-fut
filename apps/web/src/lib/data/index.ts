/*
 * The only door to data in the web app: live-query hooks to read, named
 * commands to write. The collections and the API client are not exported.
 */
export * from './commands'
export * from './delete-commands'
export {
  attachmentAccept,
  attachmentUrl,
  uploadAttachment,
  useAttachments,
  type UploadProblem,
} from './attachments'
export { photoSrcSet, photoUrl } from './photos'
export { useMayFoundGroup } from './founding'
export * from './media'
export {
  cancelUpload,
  cancelUploads,
  cancellable,
  retryUpload,
  retryUploads,
  useUploadBatch,
  useUploads,
  type UploadItem,
} from './upload-queue'
export * from './match-log'
export { type RemovedLabel } from './toast-store'
export { boardTeam, editTeams, newTeamId } from './team-commands'
export { planNextMatch } from './next-match-commands'
export {
  createTeamDraft,
  editTeamDraft,
  removeTeamDraft,
  renameTeamDraft,
} from './team-draft-commands'
export { setCurrentGroup } from './current-group'
export { DataBoundary, DataGate } from './data-gate'

export * from './errors'
export * from './insights'
export * from './network'
export * from './venue-agenda'
export * from './venue-page'
export * from './invite-view'
export * from './keeper-job'
export * from './career'
export * from './day-ledger'
export * from './people'
export * from './player-links'
export * from './persona'
export { useOwnSubjects, useViewer } from './viewer'
export * from './queries'
export * from './day-rows'
export { coreSubject, cupSubject, daySubject, meSubject, subjectOfMatch } from './subjects/rows'
export { useMatchTeams, useSideTeams } from './side-teams'
export * from './venue-commands'
export * from './place-commands'
export * from './hiring-commands'
export * from './competition-awards'
export { useContacts } from './contact'
export { useAskAhead, useHistoryPages, useVenueDirectoryPages } from './named-queries'
/* The seam for a copy of answers kept off the network (C22.7). */
export {
  onNamedAnswer,
  seedHistoryPage,
  seedHistorySlice,
  seedNamedAnswer,
  confirmKept,
  type Answered,
  type AnswerTag,
} from './named-queries'
export { onSubjectLost } from './subjects/store'
export { useSubjectOpen } from './subject-open'
export { intentProps, readAheadAround } from './subjects/prefetch'
export { resetMockData } from './backend'
export { newId, now, useNow, useToday } from './clock'
export { prototypeEnabled } from './prototype'
export {
  abandonGame,
  addGame,
  changeCompetitionPlayers,
  changeSettings,
  setCompetitionDates,
  changeStages,
  competitionTeams,
  createChampionship,
  createSeries,
  editCompetitionTeams,
  issueRuling,
  markNoticesSeen,
  newCompetitionId,
  planGames,
  recordWalkover,
  recordResult,
  resetGame,
  restoreGame,
  setCompetitionAddress,
  startSeason,
  updateCompetition,
} from './competition-commands'
export { useGroupDays } from './group-days'
export { useGroupForm, type GroupForm } from './group-form'
export { useInGroup } from './in-group'
export { useAskGroupStats, useGroupStats } from './group-stats'
export { useSeriesTable } from './series-table'
export { useComingGames } from './coming-games'
export { useAskGroupFormAndBonds, useGroupBonds } from './group-bonds'
export {
  useAddressFree,
  useChampionshipPage,
  useLeague,
  useGroupMoney,
  useGroupMoneyUnwaited,
  useNamedQueryKept,
  useSessionLanding,
} from './named-queries'
export { usePlayerReviewRows, usePlayerReviewsView, useReviewOptions } from './reviews'
export { useTrustProfile } from './trust'
export {
  useAskFactsAhead,
  useGroupFactsKept,
  useGroupFactsPages,
  type GroupFactsPages,
} from './named-queries'
