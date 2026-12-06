import { type CompetitionId, type SessionId, type TeamId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { type ComponentProps } from 'react'
import { type TeamTab } from '../team-page/team-search'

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
 * page opens with that other team beside it; with `tab`, on that tab, as
 * when the page itself switches team.
 */
export function TeamPageLink({
  place,
  teamId,
  compareWith,
  tab,
  replace = false,
  ...rest
}: Omit<ComponentProps<'a'>, 'href' | 'target'> & {
  place: BoardPlace
  teamId: TeamId
  compareWith?: TeamId | undefined
  tab?: TeamTab | undefined
  /**
   * From inside a team page (its team switch, its comparison): the page stays
   * one step of history, so back leaves it in one tap (C14.2).
   */
  replace?: boolean
}) {
  const search = {
    ...(compareWith === undefined ? {} : { com: compareWith }),
    ...(tab === undefined ? {} : { aba: tab }),
  }
  return place.kind === 'session' ? (
    <Link
      {...rest}
      to="/app/pelada/$sessionId/times/$teamId"
      params={{ sessionId: place.sessionId, teamId }}
      search={search}
      replace={replace}
    />
  ) : (
    <Link
      {...rest}
      to="/app/campeonatos/$competitionId/times/$teamId"
      params={{ competitionId: place.competitionId, teamId }}
      search={search}
      replace={replace}
    />
  )
}
