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
import { send } from './send'
import { subjectCollections } from './subjects/collections'
import { useSubjectsReady } from './subjects/ready'
import { cupSubject, useSubjectRows } from './subjects/rows'

/** None for an award until its first ballot. */
export function useCompetitionPolls(competitionId: CompetitionId): CompetitionPoll[] {
  /* The championship's own subject: its polls travel there. */
  useSubjectsReady(cupSubject(competitionId))
  const rows = useSubjectRows('competitionPolls')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q.from({ row: rows }).where(({ row }) => eq(row.competitionId, competitionId)),
    ).data ?? noPolls
  )
}

const noPolls: CompetitionPoll[] = []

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

/** Before its days run out. Nothing reopens it, so the screen asks first. */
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
  const poll = [...(subjectCollections().competitionPolls?.values() ?? [])].find(
    (row) => row.competitionId === competitionId && row.award === input.award,
  )
  return send('submitCompetitionBallot', {
    competitionId,
    pollId: poll?.id ?? PollId.parse(newId()),
    award: input.award,
    ranking: input.ranking.map((id) => PlayerId.parse(id)),
  })
}
