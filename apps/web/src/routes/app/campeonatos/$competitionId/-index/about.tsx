import {
  GroupId,
  competitionPlaces,
  displayName,
  localInstant,
  isTableStage,
  placeCourts,
  presetIds,
  type Competition,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CalendarDays, MapPin, ScrollText, Users, Workflow } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { setCompetitionDescription, useMemberships, usePlayers, useVenues } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { AboutCard } from '../../../-shared/about/about-card'
import { PlayerAvatar } from '../../../-shared/player-avatar'
import { PlayerLink } from '../../../-shared/player-peek'

const linkClass =
  'rounded-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-action'

/**
 * "Sobre o campeonato": what its organizers wrote, then what is always known
 * about it, the same block for everyone: its format, its rules in short, its
 * places, its dates and who organizes it. Organizers write the text in place
 * and reach each fact's own screen from its name.
 */
export function AboutBlock({
  competition,
  manages,
}: {
  competition: Competition
  manages: boolean
}) {
  const intl = useIntl()
  const venues = useVenues()
  const players = usePlayers()
  /* A championship of no group has no organizers here: nobody matches. */
  const memberships = useMemberships(competition.groupId ?? GroupId.parse('none'))
  const organizers =
    competition.groupId === undefined
      ? []
      : memberships
          .filter((row) => row.role === 'admin')
          .flatMap((row) => {
            const player = players.get(row.playerId)
            return player === undefined ? [] : [player]
          })
  const preset = presetIds.find((id) => id === competition.preset)
  const listed = placeCourts(venues, competitionPlaces(competition))
  const table = competition.stages.find(isTableStage)
  const dates = intl.formatDateTimeRange(
    localInstant(competition.startsAt, competition.timeZone),
    localInstant(competition.endsAt, competition.timeZone),
    {
      timeZone: competition.timeZone,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    },
  )
  const params = { competitionId: competition.id }

  return (
    <AboutCard
      description={competition.description}
      editable={manages}
      testId="championship-about"
      words={{
        title: intl.formatMessage({ id: 'championship.about.title' }),
        help: intl.formatMessage({ id: 'championship.about.help' }),
        placeholder: intl.formatMessage({ id: 'championship.about.placeholder' }),
      }}
      onSave={(description) => {
        void setCompetitionDescription({ competitionId: competition.id, description })
      }}
    >
      {competition.description === undefined && !manages ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="championship.about.none" />
        </p>
      ) : null}
      <dl className="flex flex-col gap-3 text-sm" data-testid="championship-about-facts">
        <Fact
          icon={<Workflow />}
          term={
            manages ? (
              <Link
                to="/app/campeonatos/$competitionId/formato"
                params={params}
                className={linkClass}
              >
                <FormattedMessage id="championship.about.format" />
              </Link>
            ) : (
              <FormattedMessage id="championship.about.format" />
            )
          }
        >
          {preset ? (
            <>
              <FormattedMessage id={`preset.${preset}.name`} />
              {dot}
            </>
          ) : null}
          {intl.formatList(
            competition.stages.map((stage) => stage.name),
            { type: 'unit' },
          )}
        </Fact>
        <Fact
          icon={<ScrollText />}
          term={
            manages ? (
              <Link
                to="/app/campeonatos/$competitionId/regras"
                params={params}
                className={linkClass}
              >
                <FormattedMessage id="championship.about.rules" />
              </Link>
            ) : (
              <FormattedMessage id="championship.about.rules" />
            )
          }
        >
          <ul className="flex flex-col">
            <li>
              <FormattedMessage
                id="championship.about.rules.game"
                values={{ players: competition.playersPerTeam, minutes: competition.matchMinutes }}
              />
            </li>
            {table ? (
              <li>
                <FormattedMessage id="championship.about.rules.points" values={table.points} />
              </li>
            ) : null}
            {/* No yellows to count: cards never suspend, and nothing is said of them. */}
            {competition.discipline.yellows === 0 ? null : (
              <li>
                <FormattedMessage
                  id="championship.about.rules.cards"
                  values={{
                    yellows: competition.discipline.yellows,
                    games: competition.discipline.yellowGames,
                  }}
                />
              </li>
            )}
          </ul>
        </Fact>
        <Fact icon={<MapPin />} term={<FormattedMessage id="places.title" />}>
          {listed.length === 0 ? (
            <span className="text-text-muted">
              <FormattedMessage id="championship.about.places.none" />
            </span>
          ) : (
            <ul className="flex flex-col">
              {listed.map(({ venue, courts }) => (
                <li key={venue.id}>
                  <Link
                    to="/app/campo/$venueId"
                    params={{ venueId: venue.id }}
                    className={linkClass}
                  >
                    {venue.name}
                  </Link>
                  {courts.length > 0 ? (
                    <span className="text-text-muted">
                      {dot}
                      {intl.formatList(
                        courts.map((court) => court.name),
                        { type: 'conjunction' },
                      )}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Fact>
        <Fact icon={<CalendarDays />} term={<FormattedMessage id="championship.dates" />}>
          {dates}
        </Fact>
        <Fact icon={<Users />} term={<FormattedMessage id="championship.about.organizers" />}>
          {organizers.length === 0 ? (
            <span className="text-text-muted">
              <FormattedMessage id="championship.about.organizers.none" />
            </span>
          ) : (
            <ul className="flex flex-wrap gap-x-4">
              {organizers.map((player) => (
                <li key={player.id} className="flex min-h-11 min-w-0 items-center gap-2">
                  <PlayerAvatar player={player} size="sm" zoomable={false} />
                  <PlayerLink playerId={player.id} className={linkClass}>
                    {displayName(player)}
                  </PlayerLink>
                </li>
              ))}
            </ul>
          )}
        </Fact>
      </dl>
    </AboutCard>
  )
}

function Fact({ icon, term, children }: { icon: ReactNode; term: ReactNode; children: ReactNode }) {
  return (
    <div className="flex gap-2">
      <span aria-hidden="true" className="mt-0.5 shrink-0 text-text-muted [&>svg]:size-4">
        {icon}
      </span>
      <div className="flex min-w-0 flex-col">
        <dt className="text-xs text-text-muted">{term}</dt>
        <dd className="min-w-0 break-words">{children}</dd>
      </div>
    </div>
  )
}
