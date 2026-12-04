import {
  displayName,
  squadOf,
  type BoardTarget,
  type BoardTeam,
  type PlayerId,
  type TeamId,
} from '@repo/domain'
import { useEffect, useState } from 'react'
import { useIntl } from 'react-intl'
import { addPlayers, answerSession, markPresence, useMemberships } from '@/lib/data'
import { type Candidate, type CandidateGroup } from '../../../../-shared/player-add/player-search'
import { type BoardAdding } from '../../../../-shared/team-board/adding'
import { moved, type Edit } from '../../../../-shared/team-board/team-actions'
import { type SessionDay } from '../use-session-day'

/** Where someone lands once they can play: a team, or the people waiting. */
type Pending = ReadonlyMap<PlayerId, TeamId | null>

/**
 * What a session's board columns can add: the day's participants (from the
 * people waiting, another team or marked absent) and, for an organizer
 * (whose answers for others the day takes until it is called off), anyone
 * else in the group or someone new.
 *
 * Someone who is not playing yet is first confirmed (and someone new first
 * added to the group), and only moved once the day lists them as able to
 * play: a move made before would put them on a team the board then calls
 * gone. Answers and new members are not undone with the move, as on the
 * session's page: undo would be a way around the line.
 */
export function useBoardAdding(
  day: SessionDay,
  teams: readonly BoardTeam[],
  onEdit: (edit: Edit) => void,
): BoardAdding {
  const intl = useIntl()
  const { session, roster, squad, can } = day
  const memberships = useMemberships(session.groupId)
  const [pending, setPending] = useState<Pending>(() => new Map())

  /* Only an organizer answers for someone; on a live or finished day, to put the list right. */
  const takesAnswers = session.status !== 'cancelled' && can('session.manage')
  /* A full day puts a new "in" on the waiting list, where no team can take them. */
  const full = session.capacity !== undefined && roster.confirmed.length >= session.capacity

  function teamOf(playerId: PlayerId): BoardTeam | undefined {
    return teams.find((team) => squadOf(team.lineup).includes(playerId))
  }

  function move(playerId: PlayerId, column: TeamId | null): void {
    const target: BoardTarget =
      column === null ? { kind: 'waiting' } : { kind: 'team', teamId: column }
    const edit = moved(
      [...teams],
      squad,
      { playerId, teamId: teamOf(playerId)?.id ?? null },
      target,
    )
    if (edit) onEdit(edit)
  }

  /* Whoever became able to play goes where they were picked for, one per render. */
  useEffect(() => {
    for (const [playerId, column] of pending) {
      if (squad.byId.get(playerId)?.available !== true) continue
      const next = new Map(pending)
      next.delete(playerId)
      setPending(next)
      move(playerId, column)
      return
    }
  })

  function later(playerId: PlayerId, column: TeamId | null): void {
    setPending((current) => new Map(current).set(playerId, column))
  }

  function groups(column: TeamId | null): readonly CandidateGroup[] {
    const own = column === null ? undefined : teams.find((team) => team.id === column)
    const here = new Set(
      own === undefined
        ? squad.poolIds.filter((id) => teamOf(id) === undefined)
        : squadOf(own.lineup),
    )
    const collator = new Intl.Collator(intl.locale)
    function byName(a: Candidate, b: Candidate): number {
      return collator.compare(a.name, b.name)
    }

    const confirmed = new Set(roster.confirmed.map((row) => row.playerId))
    /* The people waiting first, as they are who a team usually takes; then other teams', then who is absent. */
    const participants = roster.confirmed
      .flatMap((attendance) => {
        const person = squad.byId.get(attendance.playerId)
        if (!person || here.has(person.id)) return []
        const team = teamOf(person.id)
        const absent = attendance.present === false
        const rank = absent ? 2 : team === undefined ? 0 : 1
        const detail = absent
          ? intl.formatMessage({ id: 'board.add.absent' })
          : (team?.name ?? intl.formatMessage({ id: 'board.add.waiting' }))
        return [{ rank, candidate: { player: person.player, name: person.name, detail } }]
      })
      .sort((a, b) => a.rank - b.rank || byName(a.candidate, b.candidate))
      .map((row) => row.candidate)
    const result: CandidateGroup[] = [
      {
        key: 'participants',
        label: intl.formatMessage({ id: 'board.add.participants' }),
        people: participants,
        idle: true,
      },
    ]
    if (!takesAnswers) return result

    const waitlisted = new Set(roster.waitlist.map((row) => row.playerId))
    const out = new Set(roster.out.map((row) => row.playerId))
    const others = memberships.flatMap((membership): Candidate[] => {
      if (confirmed.has(membership.playerId)) return []
      const person = squad.byId.get(membership.playerId)
      if (!person) return []
      const onList = waitlisted.has(person.id)
      return [
        {
          player: person.player,
          name: displayName(person.player),
          detail: intl.formatMessage({
            id: onList
              ? 'board.add.waitlist'
              : out.has(person.id)
                ? 'board.add.out'
                : 'board.add.unanswered',
          }),
          /* Answering "in" again changes nothing for who is already on the list. */
          disabled: full || onList,
        },
      ]
    })
    result.push({
      key: 'others',
      label: intl.formatMessage({ id: full ? 'board.add.others.full' : 'board.add.others' }),
      people: others.sort(byName),
    })
    return result
  }

  /* Cheap: whether any participant is somewhere else than this column. The group waits for `groups`. */
  function has(column: TeamId | null): boolean {
    if (takesAnswers) return true
    const own = column === null ? undefined : teams.find((team) => team.id === column)
    const here = own === undefined ? undefined : squadOf(own.lineup)
    return roster.confirmed.some((attendance) =>
      here === undefined
        ? attendance.present === false || teamOf(attendance.playerId) !== undefined
        : !here.includes(attendance.playerId),
    )
  }

  function pick(playerId: PlayerId, column: TeamId | null): void {
    const attendance = roster.confirmed.find((row) => row.playerId === playerId)
    if (attendance === undefined) {
      if (!takesAnswers || full) return
      void answerSession({ sessionId: session.id, playerId, answer: 'in' }).then((answered) => {
        if (answered) later(playerId, column)
      })
      return
    }
    if (attendance.present === false) {
      /* Back from absent: present first, then where they were picked for. */
      markPresence({ attendanceId: attendance.id, present: true })
      later(playerId, column)
      return
    }
    move(playerId, column)
  }

  async function create(name: string, column: TeamId | null): Promise<boolean> {
    const [firstName = name, ...rest] = name.split(/\s+/)
    const lastName = rest.join(' ')
    const added = await addPlayers(
      {
        groupId: session.groupId,
        players: [{ firstName, ...(lastName === '' ? {} : { lastName }) }],
      },
      /* Their answer follows, and undoing the first of the two would leave half. */
      { undoable: false },
    )
    const playerId = added?.[0]
    if (playerId === undefined) return false
    const answered = await answerSession({ sessionId: session.id, playerId, answer: 'in' })
    if (answered) later(playerId, column)
    return answered
  }

  return {
    groups,
    has,
    pick,
    ...(takesAnswers && !full ? { create } : {}),
  }
}
