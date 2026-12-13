import {
  effectiveEvents,
  mediaOfMatch,
  MatchId,
  placeOfMatch,
  sessionPlaces,
  sideStart,
  squadOf,
  withReinforcement,
  type Match,
  type Media,
  type Session,
} from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Palette, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { Tooltip } from '@/components/ui/tooltip'
import {
  coreSubject,
  daySubject,
  discardMatch,
  editTeams,
  setMatchPlace,
  useGroup,
  useMediaOfMatch,
  useMemberships,
  useSession,
  useNamedVenues,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { MediaHighlights } from '../../../../-shared/media/media-highlights'
import { useLineMedia } from '../../../../-shared/media/line-media'
import { ConfirmDelete } from '../../../../-shared/confirm-delete'
import { NotFound } from '../../../../-shared/not-found'
import { MatchPlaceLine } from '../../../../-shared/places/match-place'
import { Screen } from '../../../../-shared/screen'
import { useSessionMediaScope } from '../../-shared/media-scope'
import { useSessionAccess } from '../../-shared/use-session-access'
import { TeamLink, useTeamPages } from '../../-shared/team-link'
import { useSessionDay } from '../../-shared/use-session-day'
import { Lineups } from '../../../../-shared/match/lineups'
import { MatchColoursSheet } from '../../../../-shared/match/match-colours'
import { MatchNumbers } from '../../../../-shared/match/match-numbers'
import { MatchTimesButton, MatchTimesLine } from '../../../../-shared/match/match-times'
import { Reinforcements } from '../../../../-shared/match/reinforcements'
import { Scoreboard } from '../../../../-shared/match/scoreboard'
import { Timeline } from '../../../../-shared/match/timeline'
import { dropFromMatch, reinforceMatch } from '../../../../-shared/match/reinforce'
import { pageHead } from '@/lib/head'
import { useTeamName } from '@/lib/team-label'
import { SessionTeamNames } from '../../-shared/session-team-names'

export const Route = createFileRoute('/app/pelada/$sessionId/partidas/$matchId/')({
  head: () => pageHead({ title: 'meta.session.match.title' }),
  params: { parse: (raw) => ({ matchId: MatchId.parse(raw.matchId) }) },
  component: MatchScreen,
})

const views = ['timeline', 'lineups', 'numbers'] as const
type View = (typeof views)[number]

function MatchScreen() {
  const { sessionId, matchId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return (
    <SessionTeamNames sessionId={session.id}>
      <GuardedMatch session={session} matchId={matchId} />
    </SessionTeamNames>
  )
}

function GuardedMatch({ session, matchId }: { session: Session; matchId: Match['id'] }) {
  const access = useSessionAccess(session)
  if (access === 'visitor') return <NotFound />
  return access === 'member' ? (
    <MemberMatch session={session} matchId={matchId} />
  ) : (
    <MatchDetail session={session} matchId={matchId} member={false} media={noMedia} />
  )
}

const noMedia: Media[] = []

/** The match's photos and videos are its group's history: members alone read them. */
function MemberMatch({ session, matchId }: { session: Session; matchId: Match['id'] }) {
  const media = useMediaOfMatch(session.groupId, matchId)
  return <MatchDetail session={session} matchId={matchId} member media={media} />
}

function MatchDetail({
  session,
  matchId,
  member,
  media,
}: {
  session: Session
  matchId: Match['id']
  member: boolean
  media: Media[]
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const group = useGroup(session.groupId)
  const format = useFormat()
  const navigate = useNavigate()
  const day = useSessionDay(session)
  const [view, setView] = useState<View>('timeline')
  const [colouring, setColouring] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const teamPages = useTeamPages(session)
  const mediaScope = useSessionMediaScope(session, day.play)
  const venues = useNamedVenues([daySubject(session.id), coreSubject(session.groupId)])
  const lineMedia = useLineMedia(mediaScope)
  const members = useMemberships(session.groupId)

  const index = day.play.matches.findIndex((row) => row.id === matchId)
  const match = day.play.matches[index]
  if (!match) return <NotFound />
  const events = day.play.eventsByMatch.get(match.id) ?? []
  const home = sideStart(match, events, 'home')
  const away = sideStart(match, events, 'away')
  if (!home || !away) return <NotFound />
  const editable = day.can('board.operate')
  /* Numbers come from the lines; a match logged as a score alone has none to show. */
  const counted = effectiveEvents(events).length > 0
  const recorded = squadOf(home.lineup).length + squadOf(away.lineup).length > 0
  const offered = views.filter((value) => value !== 'numbers' || counted)
  const shown = offered.includes(view) ? view : 'timeline'
  const mediaByLine = mediaOfMatch(media, events, match.id).byLine

  return (
    <Screen
      group={group}
      columns
      className="lg:flex-row lg:gap-0 lg:px-0 lg:pt-0 lg:pb-0"
      title={intl.formatMessage({ id: 'match.title' }, { number: index + 1 })}
      kicker={
        match.startedAt === undefined
          ? format.date(session.startsAt)
          : intl.formatMessage(
              { id: 'session.when' },
              { day: format.date(match.startedAt), time: format.time(match.startedAt) },
            )
      }
      back={{ to: '/app/pelada/$sessionId/partidas', params: { sessionId: session.id } }}
      /* A match is worked on from its back arrow: no bottom bar under it on a phone. */
      bottomBar={false}
      {...(editable
        ? {
            actions: (
              <>
                {match.status === 'discarded' ? null : (
                  <MatchTimesButton match={match} day={session.startsAt} />
                )}
                {/* Named in words from a tablet up: the colours are easy to miss as an icon. */}
                <Tooltip label={intl.formatMessage({ id: 'match.colours' })}>
                  <button
                    type="button"
                    data-testid="match-colours"
                    className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 font-semibold hover:bg-surface-muted max-md:w-11 max-md:px-0 max-md:justify-center"
                    onClick={() => {
                      setColouring(true)
                    }}
                  >
                    <Palette aria-hidden="true" className="size-5" />
                    <span className="max-md:sr-only">
                      <FormattedMessage id="match.colours" />
                    </span>
                  </button>
                </Tooltip>
                <IconButton
                  label={intl.formatMessage({ id: 'match.discard' })}
                  data-testid="match-discard"
                  /* On a phone the page's foot has it in words: the header keeps room for the title. */
                  className="max-md:hidden"
                  onClick={() => {
                    setDeleting(true)
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </IconButton>
              </>
            ),
          }
        : {})}
    >
      <div
        className="scroll-thin relative flex min-w-0 flex-col gap-4 md:gap-6 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:px-8 lg:py-6"
        data-testid="match-main"
      >
        <Scoreboard
          match={match}
          events={events}
          home={home}
          away={away}
          squad={day.squad}
          wrap={(team, content, className) => (
            <TeamLink
              sessionId={session.id}
              teamId={team.id}
              pages={teamPages}
              className={className}
            >
              {content}
            </TeamLink>
          )}
        />
        <MatchPlaceLine
          venues={venues}
          places={sessionPlaces(session)}
          value={placeOfMatch(match, session, venues)}
          className="-mt-2 self-center md:-mt-4"
          onChange={
            editable && match.status !== 'discarded'
              ? (place) => {
                  void setMatchPlace({ matchId: match.id, place })
                }
              : undefined
          }
        />
        <MatchTimesLine
          match={match}
          day={session.startsAt}
          editable={editable && match.status !== 'discarded'}
          className="-mt-3 self-center md:-mt-5"
        />

        {member ? (
          <MediaHighlights
            scope={mediaScope}
            media={media}
            title={intl.formatMessage({ id: 'media.match.title' })}
            all={{ to: '/app/pelada/$sessionId/midia', params: { sessionId: session.id } }}
            matchId={match.id}
            offerWhenEmpty={match.status !== 'scheduled'}
          />
        ) : null}

        <div className="lg:hidden">
          <Segmented
            label={intl.formatMessage({ id: 'match.view' })}
            value={shown}
            onValueChange={setView}
            options={offered.map((value) => ({
              value,
              label: intl.formatMessage({ id: `match.view.${value}` }),
            }))}
          />
        </div>

        {/* With nothing on the pitch, the numbers are the story and come first. */}
        <div
          className={cn(
            'flex-col gap-4 md:gap-6',
            shown === 'timeline' ? 'hidden lg:flex' : 'flex',
            !recorded && 'flex-col-reverse',
          )}
        >
          <section
            aria-labelledby="match-lineups-heading"
            className={cn('flex-col gap-3', shown === 'lineups' ? 'flex' : 'hidden lg:flex')}
          >
            <Heading id="match-lineups-heading" view="lineups" />
            <Lineups
              match={match}
              events={events}
              squad={day.squad}
              bonds={day.bonds}
              form={day.form}
              teams={day.play.teams}
              onTeamEdit={(team, next) => {
                void editTeams({
                  sessionId: session.id,
                  before: [team],
                  after: [next],
                })
              }}
              reinforcements={
                <Reinforcements
                  home={home}
                  away={away}
                  squad={day.squad}
                  candidates={[...day.squad.poolIds, ...members.map((row) => row.playerId)]}
                  editable={editable && match.status !== 'discarded'}
                  words={{ match: 'reinforcement.scope.match', whole: 'reinforcement.scope.day' }}
                  whole={(side) =>
                    day.play.teams.some((team) => team.id === (side === 'home' ? home : away).id)
                  }
                  onAsk={async (side, playerId, scope) => {
                    const sheet = side === 'home' ? home : away
                    if (!(await reinforceMatch(match, sheet, playerId))) return false
                    /* For the rest of the day the team of now carries them too: its own edit. */
                    const team = day.play.teams.find((row) => row.id === sheet.id)
                    if (scope !== 'whole' || team === undefined) return true
                    return editTeams({
                      sessionId: session.id,
                      before: [team],
                      after: [withReinforcement(team, playerId)],
                    })
                  }}
                  onRemove={(side, playerId) =>
                    dropFromMatch(match, side === 'home' ? home : away, playerId)
                  }
                />
              }
              editable={editable}
              member={member}
              teamName={(team) => (
                <TeamLink
                  sessionId={session.id}
                  teamId={team.id}
                  pages={teamPages}
                  className="focus-visible:outline-on-pitch"
                >
                  {teamName(team)}
                </TeamLink>
              )}
              onColours={
                editable
                  ? () => {
                      setColouring(true)
                    }
                  : undefined
              }
            />
          </section>
          {counted ? (
            <section
              aria-labelledby="match-numbers-heading"
              className={cn('flex-col gap-3', shown === 'numbers' ? 'flex' : 'hidden lg:flex')}
            >
              <Heading id="match-numbers-heading" view="numbers" />
              <div className="w-full lg:max-w-2xl">
                <MatchNumbers
                  match={match}
                  events={events}
                  teamName={(team) => (
                    <TeamLink sessionId={session.id} teamId={team.id} pages={teamPages}>
                      {teamName(team)}
                    </TeamLink>
                  )}
                />
              </div>
            </section>
          ) : null}
        </div>

        {/* Also in words at the end, where a page's delete is looked for. */}
        {editable && match.status !== 'discarded' ? (
          <div className="border-t border-border pt-4">
            <Button
              variant="danger"
              size="sm"
              data-testid="match-discard-bottom"
              onClick={() => {
                setDeleting(true)
              }}
            >
              <Trash2 aria-hidden="true" className="size-4" />
              <FormattedMessage id="match.discard" />
            </Button>
          </div>
        ) : null}
      </div>

      <aside
        aria-labelledby="match-timeline-heading"
        className={cn(
          'scroll-thin relative @container min-w-0 flex-col gap-3 lg:w-88 lg:shrink-0 lg:overflow-y-auto lg:overscroll-contain lg:border-l lg:border-border lg:px-5 lg:pb-6 xl:w-96 2xl:w-md',
          shown === 'timeline' ? 'flex' : 'hidden lg:flex',
        )}
        data-testid="match-timeline"
      >
        <Heading id="match-timeline-heading" view="timeline" className="lg:pt-6" />
        <Timeline
          match={match}
          events={events}
          squad={day.squad}
          session={session}
          editable={editable}
          mediaByLine={mediaByLine}
          onAttach={lineMedia.onAttach}
        />
        {lineMedia.sheet}
      </aside>

      {editable ? (
        <MatchColoursSheet
          open={colouring}
          onOpenChange={setColouring}
          match={match}
          home={home}
          away={away}
          teams={day.play.teams}
        />
      ) : null}
      {editable ? (
        <ConfirmDelete
          open={deleting}
          onOpenChange={setDeleting}
          title={intl.formatMessage({ id: 'delete.match.title' })}
          description={intl.formatMessage({ id: 'delete.match.description' })}
          confirm={intl.formatMessage({ id: 'match.discard' })}
          testId="match-delete-dialog"
          onConfirm={async () => {
            const discarded = await discardMatch({ matchId: match.id })
            if (discarded) {
              void navigate({
                to: '/app/pelada/$sessionId/partidas',
                params: { sessionId: session.id },
              })
            }
            return discarded
          }}
        />
      ) : null}
    </Screen>
  )
}

/** A part's name over it from desktop, where no tab says it. */
function Heading({ id, view, className }: { id: string; view: View; className?: string }) {
  return (
    <h2
      id={id}
      className={cn(
        'sr-only text-sm font-semibold tracking-wide text-text-muted uppercase lg:not-sr-only',
        className,
      )}
    >
      <FormattedMessage id={`match.view.${view}`} />
    </h2>
  )
}
