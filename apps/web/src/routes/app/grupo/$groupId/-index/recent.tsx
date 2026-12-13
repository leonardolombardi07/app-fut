import {
  type Competition,
  type GroupId,
  type PlayerId,
  type Rating,
  type Session,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import {
  coreSubject,
  useGroupFactsPages,
  useGroupSeries,
  usePlayers,
  useGroupVenues,
} from '@/lib/data'
import { AboutIcon } from '../../../-shared/destination-icons'
import { Section } from '../../../-shared/screen'
import { shownScore } from '../../../-shared/skill/score-chip'
import { CompetitionCard } from '../-shared/competition-card'
import { SessionCard } from '../-shared/session-card'
import { useCompetitionFacts } from '../-shared/use-competition-facts'
import { useSessionFacts } from '../-shared/use-session-facts'
import { EmptyBlock } from './empty-block'
import { HeaderLinks, headerIconClass, headerLinkClass } from './header-links'

/*
 * A strip to swipe on a phone. Swiping is the device's gesture, so the
 * viewport decides, not the column: a mouse does not scroll sideways. The
 * strip scrolls inside itself: the page never scrolls sideways.
 */
const cardsClass = cn(
  'grid grid-cols-1 gap-3',
  'max-md:scroll-strip max-md:-mx-4 max-md:flex max-md:snap-x max-md:snap-mandatory max-md:scroll-px-4 max-md:overflow-x-auto max-md:px-4 max-md:pb-1',
  'max-md:@2xl/screen:-mx-8 max-md:@2xl/screen:scroll-px-8 max-md:@2xl/screen:px-8',
  'max-md:*:w-4/5 max-md:*:max-w-sm max-md:*:shrink-0 max-md:*:snap-start',
)

const gridClass = '@xl/recent:grid-cols-2 @5xl/recent:grid-cols-3'

export function Sessions({
  groupId,
  sessions,
  ratings,
  onSchedule,
  children,
}: {
  groupId: GroupId
  sessions: readonly Session[]
  /** The group's ratings, for the best player's score (`useGroupForm`, read once on the home). */
  ratings: ReadonlyMap<PlayerId, Rating>
  /** Opens the drawer that schedules one, for whoever may. */
  onSchedule?: (() => void) | undefined
  /** The lead pelada's card, when there is one. */
  children?: ReactNode
}) {
  const intl = useIntl()
  const players = usePlayers([coreSubject(groupId)])
  const venues = useGroupVenues(groupId)
  const factsPages = useGroupFactsPages(groupId)
  const facts = useSessionFacts(sessions, factsPages, ratings)
  const venueNames = useMemo(() => new Map(venues.map((venue) => [venue.id, venue.name])), [venues])
  const lead = children !== undefined && children !== null
  const cards = sessions.flatMap((session) => {
    const sessionFacts = facts.get(session.id)
    if (sessionFacts === undefined) return []
    const mvp = sessionFacts.mvp === null ? undefined : players.get(sessionFacts.mvp)
    return [
      <SessionCard
        key={session.id}
        session={session}
        facts={sessionFacts}
        venueName={venueNames.get(session.venueId)}
        mvp={mvp ? { player: mvp, score: shownScore(ratings.get(mvp.id)) } : undefined}
      />,
    ]
  })
  return (
    <Section
      title={intl.formatMessage({ id: 'home.sessions.title' })}
      action={
        <HeaderLinks>
          <Link
            to="/app/grupo/$groupId/sobre"
            params={{ groupId }}
            className={headerLinkClass}
            data-testid="home-about"
          >
            <AboutIcon aria-hidden="true" className={headerIconClass} />
            <FormattedMessage id="home.links.about" />
          </Link>
          <Link
            to="/app/grupo/$groupId/peladas"
            params={{ groupId }}
            className={headerLinkClass}
            data-testid="home-sessions-all"
          >
            <FormattedMessage id="home.links.allSessions" />
          </Link>
        </HeaderLinks>
      }
    >
      <div className="@container/recent">
        <div className="grid grid-cols-1 gap-3 @2xl/recent:grid-cols-2 @2xl/recent:items-start">
          {lead || cards.length > 0 ? null : (
            <div className="@2xl/recent:col-span-2">
              <EmptyBlock
                testId="home-sessions-empty"
                action={
                  onSchedule === undefined ? undefined : (
                    <Button
                      variant="secondary"
                      size="sm"
                      data-testid="home-sessions-schedule"
                      onClick={onSchedule}
                    >
                      <FormattedMessage id="home.schedule" />
                    </Button>
                  )
                }
              >
                <FormattedMessage id="home.sessions.empty" />
              </EmptyBlock>
            </div>
          )}
          {children}
          {cards.length === 0 ? null : (
            <ul
              className={cn(
                cardsClass,
                lead
                  ? '@xl/recent:grid-cols-2 @2xl/recent:grid-cols-1'
                  : cn(gridClass, '@2xl/recent:col-span-2'),
              )}
              data-testid="home-sessions"
            >
              {cards}
            </ul>
          )}
        </div>
      </div>
    </Section>
  )
}

export function Competitions({
  groupId,
  competitions,
  canCreate,
}: {
  groupId: GroupId
  competitions: readonly Competition[]
  /** Whoever may set one up gets the way to the screen that does. */
  canCreate: boolean
}) {
  const intl = useIntl()
  const venues = useGroupVenues(groupId)
  const seriesList = useGroupSeries(groupId)
  const factsPages = useGroupFactsPages(groupId)
  const facts = useCompetitionFacts(competitions, factsPages)
  const venueNames = useMemo(() => new Map(venues.map((venue) => [venue.id, venue.name])), [venues])
  const seriesNames = useMemo(
    () => new Map(seriesList.map((series) => [series.id, series.name])),
    [seriesList],
  )
  return (
    <Section
      title={intl.formatMessage({ id: 'home.competitions.title' })}
      action={
        <Link
          to="/app/grupo/$groupId/campeonatos"
          params={{ groupId }}
          className={headerLinkClass}
          data-testid="home-competitions-all"
        >
          <FormattedMessage id="home.links.allCompetitions" />
        </Link>
      }
    >
      {competitions.length === 0 ? (
        <EmptyBlock
          testId="home-competitions-empty"
          action={
            canCreate ? (
              <Link
                to="/app/campeonatos/novo"
                search={{ grupo: groupId }}
                data-testid="home-competitions-create"
                className={buttonClass({ variant: 'secondary', size: 'sm' })}
              >
                <FormattedMessage id="quick.championship" />
              </Link>
            ) : undefined
          }
        >
          <FormattedMessage id="home.competitions.empty" />
        </EmptyBlock>
      ) : (
        <div className="@container/recent">
          <ul className={cn(cardsClass, gridClass)} data-testid="home-competitions">
            {competitions.flatMap((competition) => {
              const competitionFacts = facts.get(competition.id)
              if (competitionFacts === undefined) return []
              return [
                <CompetitionCard
                  key={competition.id}
                  competition={competition}
                  facts={competitionFacts}
                  venueName={
                    competition.venueId === undefined
                      ? undefined
                      : venueNames.get(competition.venueId)
                  }
                  seriesName={
                    competition.series === undefined
                      ? undefined
                      : seriesNames.get(competition.series.seriesId)
                  }
                />,
              ]
            })}
          </ul>
        </div>
      )}
    </Section>
  )
}
