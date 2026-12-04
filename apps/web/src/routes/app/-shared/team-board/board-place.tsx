import { type CompetitionId, type SessionId, type TeamId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { type ComponentProps } from 'react'

/**
 * Whose teams a board shows: a pelada day's or a championship's. The board,
 * the pitches and the team pages are the same for both; only where a team's
 * page lives and what a session alone has (attendance, its own page) differ.
 */
export type BoardPlace =
  { kind: 'session'; sessionId: SessionId } | { kind: 'championship'; competitionId: CompetitionId }

/** The session a board belongs to, for what only a pelada day has. */
export function sessionOf(place: BoardPlace | undefined): SessionId | undefined {
  return place?.kind === 'session' ? place.sessionId : undefined
}

/**
 * A link to a team's page, wherever the team plays. With `compareWith`, the
 * page opens with that other team beside it.
 */
export function TeamPageLink({
  place,
  teamId,
  compareWith,
  ...rest
}: Omit<ComponentProps<'a'>, 'href' | 'target'> & {
  place: BoardPlace
  teamId: TeamId
  compareWith?: TeamId | undefined
}) {
  const search = compareWith === undefined ? {} : { com: compareWith }
  return place.kind === 'session' ? (
    <Link
      {...rest}
      to="/app/pelada/$sessionId/times/$teamId"
      params={{ sessionId: place.sessionId, teamId }}
      search={search}
    />
  ) : (
    <Link
      {...rest}
      to="/app/campeonatos/$competitionId/times/$teamId"
      params={{ competitionId: place.competitionId, teamId }}
      search={search}
    />
  )
}
