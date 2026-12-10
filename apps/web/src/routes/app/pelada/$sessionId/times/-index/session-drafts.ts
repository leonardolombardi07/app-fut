import { teamSetups, type BoardTeam } from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { editTeams } from '@/lib/data'
import { type DraftBoard, type DraftUse } from '../../../../-shared/team-editor/drafts/draft-editor'
import { useParticipants } from '../../-shared/team-editor/participants'
import { type SessionDay } from '../../-shared/use-session-day'

/**
 * A day takes any draft: a match's sides are a copy, so the match being
 * played and every match before it stay as they were (architecture.md section 18, "Team drafts").
 */
export function useSessionDrafts(day: SessionDay): { board: DraftBoard; use: DraftUse } {
  const intl = useIntl()
  const { session, squad, bonds, insights, play, can } = day
  const participants = useParticipants(session.id)
  const setups = useMemo(
    () => teamSetups(squad.pool.length, session.playersPerTeam),
    [squad.pool.length, session.playersPerTeam],
  )
  const live = play.matches.some((match) => match.status === 'live')
  return {
    board: {
      context: { kind: 'session', sessionId: session.id },
      place: { kind: 'session', sessionId: session.id },
      groupId: session.groupId,
      squad,
      bonds,
      insights,
      playersPerTeam: session.playersPerTeam,
      stays: new Set(),
      checksGone: true,
      blank: [],
      mayAddTeams: true,
      setups,
      ties: { view: can('ties.view'), edit: can('ties.edit') },
      onParticipants: participants.open,
      emptyText: { title: 'teams.few', hint: 'teams.few.hint' },
      names: (teams) => ({ kind: 'session', teams }),
    },
    use: {
      current: play.teams,
      blockedBy: () => undefined,
      notes: () => (live ? [intl.formatMessage({ id: 'drafts.use.live' })] : []),
      apply: (teams: BoardTeam[]) =>
        editTeams({ sessionId: session.id, before: play.teams, after: teams }),
    },
  }
}
