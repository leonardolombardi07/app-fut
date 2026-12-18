import { keepersOf, teamSetups, type PlayerId } from '@repo/domain'
import { useMemo, type ReactNode } from 'react'
import { editTeams, markPresence } from '@/lib/data'
import { BoardEditor } from '../../../../-shared/team-editor/board-editor'
import { useBoardTeams } from '../../../../-shared/team-editor/use-board-teams'
import { type Edit } from '../../../../-shared/team-board/team-actions'
import { type SessionDay } from '../use-session-day'
import { useBoardAdding } from './board-adding'
import { DayBoard, type DaySlots } from './day-board'
import { useParticipants } from './participants'
import { TeamNamesProvider } from '../../../../-shared/team-names'
import { withoutKeepers } from '../../../../-shared/use-squad'

/** A pelada day's teams on the shared board, with the day's attendance behind the people waiting. */
export function TeamEditor({
  day,
  editable,
  fill = false,
  next,
  onPlay,
  lead,
}: {
  /** At the start of the board's toolbar. */
  lead?: ReactNode
  /** Goes to where the match is played: after a start from here, and to the one being played. */
  onPlay?: (() => void) | undefined
  day: SessionDay
  editable: boolean
  /** The board takes the height that is left, with each column scrolling by itself. */
  fill?: boolean
  /** On court: what follows having teams. */
  next?: { label: ReactNode; onNext: () => void }
}) {
  const { session, bonds, form, play, roster, can } = day
  const keepers = keepersOf(session)
  /* The day's shared goalkeepers are on no team, so they never wait for one. */
  const squad = useMemo(() => withoutKeepers(day.squad, keepers), [day.squad, keepers])
  const participants = useParticipants(session.id)
  const setups = useMemo(
    () => teamSetups(squad.pool.length, session.playersPerTeam),
    [squad.pool.length, session.playersPerTeam],
  )
  const saved = play.teams
  const board = useBoardTeams({
    saved,
    squad,
    bonds,
    setups,
    suggest: editable && session.status !== 'finished',
    ties: can('ties.view'),
  })

  function commit(edit: Edit): Promise<boolean> {
    return editTeams({
      sessionId: session.id,
      /* A suggestion is not stored yet: its first change stores all of it. */
      before: saved,
      after: edit.teams,
      ...(edit.removed === undefined ? {} : { removed: edit.removed }),
      ...(edit.keepers === undefined ? {} : { keepers: { before: keepers, after: edit.keepers } }),
    })
  }

  const adding = useBoardAdding(day, board.teams, (edit) => void commit(edit))

  function markAbsent(playerId: PlayerId): void {
    const attendance = roster.confirmed.find((row) => row.playerId === playerId)
    if (attendance) markPresence({ attendanceId: attendance.id, present: false })
  }

  /* Nothing to turn on: a day is wherever its matches put it. */
  const playing = session.status === 'live' && play.matches.length > 0

  function editor(slots?: DaySlots): ReactNode {
    return (
      <BoardEditor
        place={{ kind: 'session', sessionId: session.id }}
        groupId={session.groupId}
        board={board}
        squad={squad}
        bonds={bonds}
        form={form}
        playersPerTeam={session.playersPerTeam}
        editable={editable}
        commit={commit}
        mayAddTeams
        generates
        keepers={{ of: 'session', list: keepers }}
        adding={adding}
        onParticipants={participants.open}
        onAbsent={markAbsent}
        ties={{ view: can('ties.view'), edit: can('ties.edit') }}
        checksGone={session.status !== 'finished'}
        emptyText={{ title: 'teams.few', hint: 'teams.few.hint' }}
        fill={fill}
        {...(next === undefined ? {} : { next })}
        {...(lead === undefined ? {} : { lead })}
        {...(slots ?? {})}
      />
    )
  }

  return (
    <TeamNamesProvider place={{ kind: 'session', teams: board.teams }}>
      {playing ? (
        <DayBoard day={day} operates={editable} onPlay={onPlay}>
          {editor}
        </DayBoard>
      ) : (
        editor()
      )}
    </TeamNamesProvider>
  )
}
