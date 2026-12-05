import { type GroupId, type ReviewAbout } from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { useGroupCompetitions, useMatches, useSessions } from '@/lib/data'
import { useFormat } from '@/lib/format'

/**
 * Names what a review is about, in a few words: "Pelada de 12/11", "Jogo de
 * 12/11", a championship's name, or an overall impression.
 */
export function useAboutLabel(groupId: GroupId): (about: ReviewAbout | undefined) => string {
  const intl = useIntl()
  const format = useFormat()
  const sessions = useSessions(groupId)
  const competitions = useGroupCompetitions(groupId)
  const matches = useMatches()
  return useMemo(() => {
    const sessionById = new Map(sessions.map((session) => [session.id, session]))
    const competitionById = new Map(competitions.map((row) => [row.id, row]))
    const matchById = new Map(matches.map((match) => [match.id, match]))
    return function label(about: ReviewAbout | undefined): string {
      if (about === undefined) return intl.formatMessage({ id: 'review.about.overall' })
      switch (about.kind) {
        case 'session': {
          const session = sessionById.get(about.sessionId)
          return session === undefined
            ? intl.formatMessage({ id: 'review.about.someSession' })
            : intl.formatMessage(
                { id: 'review.about.session' },
                { date: format.date(session.startsAt) },
              )
        }
        case 'match': {
          const match = matchById.get(about.matchId)
          const at = match?.startedAt ?? match?.scheduledAt
          const context = match?.context
          const competition =
            context?.kind === 'competition' ? competitionById.get(context.competitionId) : undefined
          if (at === undefined) return intl.formatMessage({ id: 'review.about.someMatch' })
          return competition === undefined
            ? intl.formatMessage({ id: 'review.about.match' }, { date: format.date(at) })
            : intl.formatMessage(
                { id: 'review.about.championshipMatch' },
                { date: format.date(at), name: competition.name },
              )
        }
        case 'competition':
          return intl.formatMessage(
            { id: 'review.about.competition' },
            { name: competitionById.get(about.competitionId)?.name ?? '' },
          )
        case 'day':
          return intl.formatMessage(
            { id: 'review.about.day' },
            {
              name: competitionById.get(about.competitionId)?.name ?? '',
              /* A calendar date: read at noon UTC, so no clock moves it to another day. */
              date: format.date(`${about.date}T12:00:00.000Z`),
            },
          )
      }
    }
  }, [competitions, format, intl, matches, sessions])
}
