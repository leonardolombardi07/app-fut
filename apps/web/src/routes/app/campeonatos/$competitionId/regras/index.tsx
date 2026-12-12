import { registrationOpen, settingsOf, shortRosters } from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Pencil } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { useNow, useSeriesList } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { useFormat } from '@/lib/format'
import { pageHead } from '@/lib/head'
import { localTime } from '@/lib/local-time'
import { space } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { Section } from '../../../-shared/screen'
import { useCourts } from '../-shared/championship-hub'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { useDatesText } from '../-shared/dates-text'
import { useOpenSettings } from '../-shared/settings/open-settings'
import { type SettingsTab } from '../-shared/settings/settings-tab'
import { TeamMark } from '../-shared/team-mark'
import { playText } from '../../-shared/championship-play'
import { useZoneName } from '../../../-shared/time-zones'

export const Route = createFileRoute('/app/campeonatos/$competitionId/regras/')({
  head: () => pageHead({ title: 'meta.competition.rules.title' }),
  component: RulesScreen,
})

function RulesScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="rules">
      {(championship) => <Rules championship={championship} />}
    </ChampionshipScreen>
  )
}

/**
 * The championship's rules as everyone reads them. Those who run it change
 * them in the settings sheet: each block's "Editar" opens it on its tab.
 */
function Rules({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const { competition } = championship
  const settings = settingsOf(competition)
  const dates = useDatesText(competition).range
  const nameOf = useZoneName()

  return (
    <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-8">
        <Block title={intl.formatMessage({ id: 'championship.rules.play' })} tab="play">
          <ul className="flex flex-col gap-1" data-testid="rules-play">
            <li className="font-semibold">{playText(intl, competition)}</li>
            <li>
              <FormattedMessage
                id="championship.rules.play.minutes"
                values={{ minutes: settings.matchMinutes }}
              />
            </li>
            <li>
              <FormattedMessage
                id="championship.rules.play.rest"
                values={{ minutes: settings.restMinutes }}
              />
            </li>
            <li className="text-text-muted">
              <FormattedMessage
                id="championship.rules.play.timeZone"
                values={{ zone: nameOf(settings.timeZone) }}
              />
            </li>
          </ul>
        </Block>
        <Block title={intl.formatMessage({ id: 'championship.dates' })} tab="dates">
          <p data-testid="rules-dates">{dates}</p>
        </Block>
        <Block title={intl.formatMessage({ id: 'rules.discipline' })} tab="rules">
          <ul className="flex flex-col gap-1" data-testid="rules-discipline">
            <li>
              <FormattedMessage
                id="championship.rules.discipline.yellows"
                values={{
                  yellows: settings.discipline.yellows,
                  games: settings.discipline.yellowGames,
                }}
              />
            </li>
            <li>
              <FormattedMessage
                id="championship.rules.discipline.red"
                values={{ games: settings.discipline.redGames }}
              />
            </li>
          </ul>
        </Block>
        <Registration championship={championship} />
        <Series championship={championship} />
      </div>
      <div className="flex min-w-0 flex-col gap-8">
        <Referees championship={championship} />
        <Availability championship={championship} />
      </div>
    </div>
  )
}

/** A block of the rules, with the way to change it for those who may. */
function Block({
  title,
  tab,
  help,
  children,
}: {
  title: string
  tab: SettingsTab
  help?: string
  children: ReactNode
}) {
  const settings = useOpenSettings()
  return (
    <Section
      title={title}
      {...(help === undefined ? {} : { help })}
      action={
        settings === undefined ? undefined : (
          <Button
            variant="ghost"
            size="sm"
            className="-my-2 min-h-11 shrink-0 px-2 sm:min-h-9"
            aria-haspopup="dialog"
            data-testid={`rules-edit-${tab}`}
            onPointerEnter={settings.preload}
            onFocus={settings.preload}
            onClick={() => {
              settings.open(tab)
            }}
          >
            <Pencil aria-hidden="true" className="size-4" />
            <FormattedMessage id="championship.rules.edit" />
            <span className="sr-only">
              {space}
              {title}
            </span>
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-3 rounded-2xl border border-border p-4 text-sm">
        {children}
      </div>
    </Section>
  )
}

function None({ id }: { id: 'rules.none' | 'rules.referees.none' }) {
  return (
    <p className="text-text-muted">
      <FormattedMessage id={id} />
    </p>
  )
}

function Registration({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const format = useFormat()
  const teamName = useTeamName()
  const at = useNow()
  const { competition } = championship
  const { registration } = settingsOf(competition)
  const short = shortRosters(competition)
  return (
    <Block title={intl.formatMessage({ id: 'rules.registration' })} tab="rules">
      <ul className="flex flex-col gap-1" data-testid="rules-registration">
        <li>
          {registration.closesAt === null ? (
            <FormattedMessage id="championship.rules.registration.open" />
          ) : (
            <FormattedMessage
              id="championship.rules.registration.until"
              values={{
                date: `${format.day(registration.closesAt)}${space}${localTime(new Date(registration.closesAt))}`,
              }}
            />
          )}
        </li>
        {registration.maxPlayers === null ? null : (
          <li>
            <FormattedMessage
              id="championship.rules.registration.max"
              values={{ count: registration.maxPlayers }}
            />
          </li>
        )}
        {registration.minPlayers === null ? null : (
          <li>
            <FormattedMessage
              id="championship.rules.registration.min"
              values={{ count: registration.minPlayers }}
            />
          </li>
        )}
      </ul>
      {registration.closesAt !== null && !registrationOpen(competition, at) ? (
        <p role="status">
          <FormattedMessage
            id="rules.registration.closed"
            values={{ date: format.day(registration.closesAt) }}
          />
        </p>
      ) : null}
      {short.length > 0 ? (
        <p role="status" className="font-semibold text-warning">
          <FormattedMessage
            id="rules.registration.short"
            values={{
              teams: intl.formatList(
                short.map((id) => teamNameById(teamName, championship.teams, id)),
              ),
            }}
          />
        </p>
      ) : null}
    </Block>
  )
}

function Referees({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { referees } = settingsOf(championship.competition)
  const games = new Map<string, number>()
  for (const match of championship.matches) {
    const id = match.context.kind === 'competition' ? match.context.refereeId : undefined
    if (id && match.status !== 'discarded') games.set(id, (games.get(id) ?? 0) + 1)
  }
  return (
    <Block title={intl.formatMessage({ id: 'rules.referees' })} tab="rules">
      {referees.length === 0 ? (
        <None id="rules.referees.none" />
      ) : (
        <ul className="flex flex-col divide-y divide-border" data-testid="referees">
          {referees.map((referee) => (
            <li key={referee.id} className="flex min-h-11 flex-col justify-center py-1">
              <span className="font-semibold">
                <FormattedMessage
                  id="rules.referee.row"
                  values={{
                    name: referee.name,
                    team:
                      referee.teamId === null || !championship.teams.has(referee.teamId)
                        ? 'none'
                        : teamNameById(teamName, championship.teams, referee.teamId),
                  }}
                />
              </span>
              <span className="text-text-muted">
                <FormattedMessage
                  id="rules.referee.games"
                  values={{ count: games.get(referee.id) ?? 0 }}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Block>
  )
}

function Availability({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const format = useFormat()
  const teamName = useTeamName()
  const courts = useCourts(championship.competition)
  const { availability } = settingsOf(championship.competition)
  function when(at: string): string {
    return `${format.shortDay(at)}${space}${localTime(new Date(at))}`
  }
  return (
    <Block
      title={intl.formatMessage({ id: 'rules.availability' })}
      help={intl.formatMessage({ id: 'rules.availability.hint' })}
      tab="rules"
    >
      <h3 className="font-semibold">
        <FormattedMessage id="rules.blackouts" />
      </h3>
      {availability.blackouts.length === 0 ? (
        <None id="rules.none" />
      ) : (
        <ul className="flex flex-col gap-1" data-testid="blackouts">
          {availability.blackouts.map((row) => (
            <li key={row.id}>
              <FormattedMessage
                id="rules.blackout.row"
                values={{
                  court:
                    courts.find((court) => court.id === row.courtId)?.name ??
                    intl.formatMessage({ id: 'rules.blackout.all' }),
                  from: when(row.from),
                  to: when(row.to),
                }}
              />
              {row.reason ? (
                <span className="text-text-muted">
                  {space}
                  <FormattedMessage
                    id="rules.blackout.reasonShown"
                    values={{ reason: row.reason }}
                  />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <h3 className="font-semibold">
        <FormattedMessage id="rules.absences" />
      </h3>
      {availability.absences.length === 0 ? (
        <None id="rules.none" />
      ) : (
        <ul className="flex flex-col gap-1">
          {availability.absences.map((row) => (
            <li key={row.id} className="flex min-h-9 items-center gap-2">
              <TeamMark team={championship.teams.get(row.teamId)} />
              <FormattedMessage
                id="rules.absence.row"
                values={{
                  team: teamNameById(teamName, championship.teams, row.teamId),
                  from: when(row.from),
                  to: when(row.to),
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <h3 className="font-semibold">
        <FormattedMessage id="rules.hours" />
      </h3>
      {availability.hours.length === 0 ? (
        <None id="rules.none" />
      ) : (
        <ul className="flex flex-col gap-1" data-testid="team-hours">
          {availability.hours.map((row) => (
            <li key={row.teamId} className="flex min-h-9 items-center gap-2">
              <TeamMark team={championship.teams.get(row.teamId)} />
              <FormattedMessage
                id="rules.hours.row"
                values={{
                  team: teamNameById(teamName, championship.teams, row.teamId),
                  earliest: row.earliest,
                  latest: row.latest,
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </Block>
  )
}

function Series({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const { competition } = championship
  const series = useSeriesList().find((row) => row.id === competition.series?.seriesId)
  return (
    <Block title={intl.formatMessage({ id: 'rules.series' })} tab="rules">
      {series && competition.series ? (
        <>
          <p>
            <FormattedMessage
              id="rules.series.in"
              values={{
                division: competition.series.division,
                name: series.name,
                season: competition.series.season,
              }}
            />
          </p>
          <Link
            to="/app/ligas/$seriesId"
            params={{ seriesId: series.id }}
            className="flex min-h-11 items-center self-start font-semibold underline"
            data-testid="series-open"
          >
            <FormattedMessage id="rules.series.open" />
          </Link>
        </>
      ) : (
        <p className="text-text-muted">
          <FormattedMessage id="championship.rules.series.none" />
        </p>
      )}
    </Block>
  )
}
