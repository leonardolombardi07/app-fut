import { type Competition, type GroupId, type Session } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { useGroupSeries, usePlayers, useVenues, type GroupInsights } from '@/lib/data'
import { Section } from '../../../-shared/screen'
import { shownScore } from '../../../-shared/skill/score-chip'
import { CompetitionCard } from '../-shared/competition-card'
import { SessionCard } from '../-shared/session-card'
import { useCompetitionFacts } from '../-shared/use-competition-facts'
import { useSessionFacts } from '../-shared/use-session-facts'
import { EmptyBlock } from './empty-block'
import { HeaderLinks, headerLinkClass } from './header-links'

/*
 * A strip to swipe on a phone, the lists' grid anywhere else. Swiping is the
 * device's gesture, so the viewport decides, not the column: a narrow column
 * beside a side panel on a desktop stacks its cards instead, as a mouse does
 * not scroll sideways. The strip runs to the screen's edges and scrolls inside
 * itself: the page never scrolls sideways.
 */
const cardsClass = cn(
  'grid grid-cols-1 gap-3',
  'max-md:scroll-strip max-md:-mx-4 max-md:flex max-md:snap-x max-md:snap-mandatory max-md:scroll-px-4 max-md:overflow-x-auto max-md:px-4 max-md:pb-1',
  'max-md:@2xl/screen:-mx-8 max-md:@2xl/screen:scroll-px-8 max-md:@2xl/screen:px-8',
  'max-md:*:w-4/5 max-md:*:max-w-sm max-md:*:shrink-0 max-md:*:snap-start',
)

/** Two cards across where they read well, three where the column is wide. */
const gridClass = '@xl/recent:grid-cols-2 @5xl/recent:grid-cols-3'

/**
 * The group's latest peladas, with the cards of the peladas screen. The one
 * being played or coming next leads in its own card (its answer is the first
 * thing anyone comes to do); the others follow, the next first, then the
 * latest played. Its header leads to every pelada and to what the group's
 * days are: where, when and by which rules. A group with no pelada yet keeps
 * the section, which says so and offers to schedule the first.
 */
export function Sessions({
  groupId,
  sessions,
  insights,
  onSchedule,
  children,
}: {
  groupId: GroupId
  sessions: readonly Session[]
  /** From the home's single insights pass. */
  insights: GroupInsights
  /** Opens the drawer that schedules one, for whoever may: the empty section's action. */
  onSchedule?: (() => void) | undefined
  /** The lead pelada's card, when there is one. */
  children?: ReactNode
}) {
  const intl = useIntl()
  const players = usePlayers()
  const venues = useVenues()
  const facts = useSessionFacts(sessions, insights)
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
        mvp={mvp ? { player: mvp, score: shownScore(insights.ratings.get(mvp.id)) } : undefined}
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
        {/* Where there is room the lead card and the others sit side by side. */}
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

/**
 * The group's latest championships, with the cards of the championships
 * screen: the one under way first, then what is coming, then the latest
 * decided. Its header leads to every championship. A group with none keeps
 * the section, which says so and offers to set up the first.
 */
export function Competitions({
  groupId,
  competitions,
  onCreate,
}: {
  groupId: GroupId
  competitions: readonly Competition[]
  /** Opens the drawer that sets one up, for whoever may: the empty section's action. */
  onCreate?: (() => void) | undefined
}) {
  const intl = useIntl()
  const venues = useVenues()
  const seriesList = useGroupSeries(groupId)
  const facts = useCompetitionFacts(competitions)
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
            onCreate === undefined ? undefined : (
              <Button
                variant="secondary"
                size="sm"
                data-testid="home-competitions-create"
                onClick={onCreate}
              >
                <FormattedMessage id="quick.championship" />
              </Button>
            )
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
