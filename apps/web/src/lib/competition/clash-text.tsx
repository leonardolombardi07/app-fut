import { type Clash, type Competition, type TeamId } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { competitionTeamNameById } from '@/lib/team-label'

/** One schedule warning in words: who or what clashes, and with what. */
export function ClashText({ clash, competition }: { clash: Clash; competition: Competition }) {
  const intl = useIntl()
  function team(id: TeamId): string {
    return competitionTeamNameById(intl, competition, id)
  }
  function referee(id: string): string {
    return competition.referees.find((row) => row.id === id)?.name ?? ''
  }
  switch (clash.kind) {
    case 'team':
      return <FormattedMessage id="clash.team" values={{ team: team(clash.teamId) }} />
    case 'court':
      return <FormattedMessage id="clash.court" />
    case 'rest':
      return (
        <FormattedMessage
          id="clash.rest"
          values={{ team: team(clash.teamId), minutes: clash.minutes }}
        />
      )
    case 'blackout': {
      const blackout = competition.availability.blackouts.find((row) => row.id === clash.blackoutId)
      return (
        <FormattedMessage id="clash.blackout" values={{ reason: blackout?.reason ?? 'none' }} />
      )
    }
    case 'unavailable':
      return <FormattedMessage id="clash.unavailable" values={{ team: team(clash.teamId) }} />
    case 'hours': {
      const hours = competition.availability.hours.find((row) => row.teamId === clash.teamId)
      return (
        <FormattedMessage
          id="clash.hours"
          values={{
            team: team(clash.teamId),
            earliest: hours?.earliest ?? '',
            latest: hours?.latest ?? '',
          }}
        />
      )
    }
    case 'referee':
      return <FormattedMessage id="clash.referee" values={{ referee: referee(clash.refereeId) }} />
    case 'refereeTeam':
      return (
        <FormattedMessage
          id="clash.refereeTeam"
          values={{ referee: referee(clash.refereeId), team: team(clash.teamId) }}
        />
      )
  }
}
