import {
  CompetitionId,
  PlayerId,
  PollId,
  type CompetitionAward,
  type CompetitionPoll,
  type Markdown,
} from '@repo/domain'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { newId } from './clock'
import { collections } from './collections'
import { useReady } from './ready'
import { send } from './send'

/*
 * What a championship's overview adds to it (wave 16): what the organizers
 * write about it, and the vote for its awards. Both are confirmed first.
 */

/** The polls of a championship's awards: none for an award until its first ballot. */
export function useCompetitionPolls(competitionId: CompetitionId): CompetitionPoll[] {
  useReady('competitionPolls')
  return useLiveQuery((q) =>
    q
      .from({ row: collections().competitionPolls })
      .where(({ row }) => eq(row.competitionId, competitionId)),
  ).data
}

/** Write the championship's description, or take it away with `null`. */
export function setCompetitionDescription(input: {
  competitionId: string
  description: Markdown | null
}): Promise<boolean> {
  return send('setCompetitionDescription', {
    competitionId: CompetitionId.parse(input.competitionId),
    description: input.description,
  })
}

/**
 * Close the awards' vote before its days run out. Nothing reopens it, so the
 * screen asks first.
 */
export function closeCompetitionVote(input: { competitionId: string }): Promise<boolean> {
  return send('closeCompetitionVote', { competitionId: CompetitionId.parse(input.competitionId) })
}

/**
 * The viewer's ranking for one award of a championship, sent whole, as a
 * pelada's is (`submitBallot`). An empty ranking takes it back.
 */
export function submitCompetitionBallot(input: {
  competitionId: string
  award: CompetitionAward
  ranking: readonly string[]
}): Promise<boolean> {
  const competitionId = CompetitionId.parse(input.competitionId)
  /* The award's poll, or the id of the one the first ballot creates. */
  const poll = [...collections().competitionPolls.values()].find(
    (row) => row.competitionId === competitionId && row.award === input.award,
  )
  return send('submitCompetitionBallot', {
    competitionId,
    pollId: poll?.id ?? PollId.parse(newId()),
    award: input.award,
    ranking: input.ranking.map((id) => PlayerId.parse(id)),
  })
}
