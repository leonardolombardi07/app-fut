import {
  aboutKey,
  type AboutNames,
  type GroupId,
  type ReviewAbout,
  type TeamId,
} from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { useGroupCompetitions } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { competitionTeamNameById } from '@/lib/team-label'

/** What an answer says names each link: `reviewOptions`' options, `playerReviews`' `abouts`. */
export type KnownAbouts = readonly {
  about?: ReviewAbout | undefined
  names?: AboutNames | undefined
}[]

/**
 * "Pelada de 12/11", "Jogo de 12/11", a championship's name, or an overall
 * impression. A day or game is named by what the API served of it (`known`),
 * never by the history on the device; a championship by its own row.
 */
export function useAboutLabel(
  groupId: GroupId,
  known: KnownAbouts | undefined,
): (about: ReviewAbout | undefined) => string {
  const intl = useIntl()
  const format = useFormat()
  const competitions = useGroupCompetitions(groupId)
  return useMemo(() => {
    const competitionById = new Map(competitions.map((row) => [row.id, row]))
    const namesByKey = new Map(
      (known ?? []).flatMap((entry) =>
        entry.about === undefined || entry.names === undefined
          ? []
          : [[aboutKey(entry.about), entry.names] as const],
      ),
    )
    return function label(about: ReviewAbout | undefined): string {
      if (about === undefined) return intl.formatMessage({ id: 'review.about.overall' })
      const names = namesByKey.get(aboutKey(about))
      switch (about.kind) {
        case 'session':
          return names?.at === undefined
            ? intl.formatMessage({ id: 'review.about.someSession' })
            : intl.formatMessage({ id: 'review.about.session' }, { date: format.date(names.at) })
        case 'match': {
          if (names?.at === undefined) return intl.formatMessage({ id: 'review.about.someMatch' })
          const date = format.date(names.at)
          if (
            names.competitionId === undefined ||
            names.homeTeamId === undefined ||
            names.awayTeamId === undefined
          ) {
            return intl.formatMessage(
              { id: 'review.about.match' },
              { number: names.number ?? 0, date },
            )
          }
          const competition = competitionById.get(names.competitionId)
          function teamName(teamId: TeamId) {
            return competition === undefined
              ? ''
              : competitionTeamNameById(intl, competition, teamId)
          }
          return intl.formatMessage(
            { id: 'review.about.championshipMatch' },
            { home: teamName(names.homeTeamId), away: teamName(names.awayTeamId), date },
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
  }, [competitions, format, intl, known])
}
