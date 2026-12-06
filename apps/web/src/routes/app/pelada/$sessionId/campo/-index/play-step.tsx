import {
  matchPlaceAt,
  matchResultOf,
  placeOfMatch,
  sessionPlaces,
  sideStart,
  type Match,
  type MatchEvent,
  type MatchPlace,
  type MatchResult,
  type Side,
} from '@repo/domain'
import { Goal, Undo2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Stepper } from '@/components/ui/stepper'
import {
  reopenMatch,
  setMatchPlace,
  setSessionRules,
  startSessionMatch,
  useVenues,
} from '@/lib/data'
import { DayTableCard } from '../../-shared/day-table'
import { MatchPlaceLine } from '../../../../-shared/places/match-place'
import { FillPlace, type FillTarget } from '../../-shared/next-match/fill-place'
import { NextMatchPanel } from '../../-shared/next-match/next-match-panel'
import { NextRow } from '../../-shared/next-match/next-row'
import { StartLabel } from '../../-shared/next-match/start-label'
import { OutsideLine } from '../../-shared/next-match/outside-line'
import { useLiveMatchUp } from '../../-shared/match-up/use-live-match-up'
import { type SessionDay } from '../../-shared/use-session-day'
import { buzz } from '../../../../-shared/match/buzz'
import { LiveMatch } from '../../../../-shared/match/live-match'
import { DayMatches } from './day-matches'
import { MatchLines } from './match-lines'
import { useLineMedia } from '../../../../-shared/media/line-media'
import { useSessionMediaScope } from '../../-shared/media-scope'
import { cn } from '@/lib/cn'
import { ResultNote } from '@/lib/match-result'
import { scoreText } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { TeamLink, useTeamPages } from '../../-shared/team-link'
import { useSessionDeciders } from '../../-shared/session-deciders'
import { DecideSheet } from './decide-sheet'

const usualLengths = [7, 10, 15]
/** What "Outro" starts from when the match had no length. */
const otherLength = 12

/**
 * How long the next match lasts. The session's setting, so every device
 * agrees. The usual lengths are one tap; "Outro" opens the minutes to step or
 * type, for any length.
 */
function LengthPicker({ day }: { day: SessionDay }) {
  const intl = useIntl()
  const { id, matchMinutes } = day.session
  /* Asked for by hand, so the minutes stay open while they pass through a usual length. */
  const [other, setOther] = useState(false)
  /* The minutes as stepped here: each tap counts from the last, not from what the API has confirmed so far. */
  const [stepped, setStepped] = useState<number>()
  const value =
    matchMinutes === null
      ? 'free'
      : other || !usualLengths.includes(matchMinutes)
        ? 'other'
        : String(matchMinutes)

  function write(minutes: number | null): void {
    void setSessionRules({ sessionId: id, matchMinutes: minutes })
  }

  return (
    <div className="flex flex-col gap-2">
      <Segmented
        label={intl.formatMessage({ id: 'play.length' })}
        value={value}
        onValueChange={(next) => {
          setOther(next === 'other')
          setStepped(undefined)
          if (next === 'other') {
            if (matchMinutes === null) write(otherLength)
            return
          }
          write(next === 'free' ? null : Number(next))
        }}
        options={[
          ...usualLengths.map((minutes) => ({
            value: String(minutes),
            label: intl.formatMessage({ id: 'play.length.minutes' }, { minutes }),
          })),
          { value: 'other', label: intl.formatMessage({ id: 'play.length.other' }) },
          { value: 'free', label: intl.formatMessage({ id: 'play.length.free' }) },
        ]}
      />
      {value === 'other' && matchMinutes !== null ? (
        <Stepper
          label={intl.formatMessage({ id: 'play.length.custom' })}
          decreaseLabel={intl.formatMessage({ id: 'play.length.less' })}
          increaseLabel={intl.formatMessage({ id: 'play.length.more' })}
          value={stepped ?? matchMinutes}
          min={1}
          max={180}
          testId="play-length-custom"
          onValueChange={(minutes) => {
            setStepped(minutes)
            write(minutes)
          }}
        />
      ) : null}
    </div>
  )
}

/**
 * Between matches the screen is the next match itself: the start button
 * first, so the obvious match is two taps from the whistle, then the rules,
 * both sides and who is outside. Where there is room (section 4.4 of the
 * design) the start sits under the sides it starts, and the line is a column
 * of its own. Two cells of the step's grid: the next match and the line.
 */
function NextMatchSetup({
  day,
  wrap,
  first,
}: {
  day: SessionDay
  wrap: ReactNode
  /** No match played yet: no last match beside it, so the next one takes its room. */
  first: boolean
}) {
  const { session, squad, bonds } = day
  const matchUp = useLiveMatchUp(day)
  const [starting, setStarting] = useState(false)
  const [asked, setAsked] = useState<FillTarget>()
  const venues = useVenues()
  /* The default until said otherwise, which the server stamps: the common case costs nothing. */
  const [place, setPlace] = useState<MatchPlace>()
  const mayEditPlaces = day.can('session.manage')

  return (
    <>
      <div
        className={cn(
          'flex min-w-0 flex-col gap-4 @max-4xl/play:order-1',
          first ? '@4xl/play:col-span-7' : '@4xl/play:col-span-5',
        )}
      >
        {/* Where it is played is a pin beside the title: one tap to change, nothing to read past. */}
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 font-display text-4xl leading-none uppercase">
            <FormattedMessage id="play.pick" />
          </h2>
          <MatchPlaceLine
            compact
            venues={venues}
            places={sessionPlaces(session)}
            value={place ?? matchPlaceAt(session.venueId, session.courtId)}
            onChange={setPlace}
            edit={mayEditPlaces ? { kind: 'session', session } : undefined}
            testId="play-place"
          />
        </div>
        <Button
          size="court"
          fullWidth
          pending={starting}
          disabled={!matchUp.startable}
          data-testid="play-start"
          className="@4xl/play:order-2"
          onClick={() => {
            buzz([30, 50, 30])
            setStarting(true)
            void startSessionMatch({
              sessionId: session.id,
              ...matchUp.pair,
              ...(place === undefined ? {} : { place }),
            }).then((started) => {
              if (started === undefined) setStarting(false)
            })
          }}
        >
          <StartLabel matchUp={matchUp} start="play.start" />
        </Button>
        {/* Above the lineups on a phone, so starting the obvious match never needs a scroll. */}
        <div className="flex flex-col gap-4 @4xl/play:order-1">
          <LengthPicker day={day} />
        </div>
        <NextMatchPanel matchUp={matchUp} squad={squad} bonds={bonds} />
      </div>
      <div
        className={cn(
          'flex min-w-0 flex-col gap-6 @max-4xl/play:contents',
          first ? '@4xl/play:col-span-5' : '@4xl/play:col-span-3',
        )}
      >
        {/* One row on a phone at the pitch; a column of its own where there is room. */}
        <div className="min-w-0 @max-4xl/play:order-2 @4xl/play:hidden">
          <OutsideLine
            line={matchUp.line}
            squad={squad}
            resting={matchUp.resting}
            folded
            onPick={(playerId) => {
              setAsked({ kind: 'outside', playerId })
            }}
          />
        </div>
        <div className="hidden min-w-0 @4xl/play:block">
          <OutsideLine
            line={matchUp.line}
            squad={squad}
            resting={matchUp.resting}
            onPick={(playerId) => {
              setAsked({ kind: 'outside', playerId })
            }}
          />
        </div>
        <div className="@max-4xl/play:order-4 @4xl/play:mt-auto">{wrap}</div>
      </div>
      <FillPlace
        target={asked}
        onClose={() => {
          setAsked(undefined)
        }}
        matchUp={matchUp}
        squad={squad}
      />
    </>
  )
}

/**
 * A match being played, and the next one prepared beside it. On a phone the
 * next match is one row under "Encerrar jogo" that opens it as a sheet; where
 * there is room it stays in sight, with the line, so nothing is behind a tap.
 */
function LiveDay({
  day,
  live,
  number,
  events,
  onAttach,
}: {
  day: SessionDay
  live: Match
  number: number
  events: readonly MatchEvent[]
  onAttach: Parameters<typeof MatchLines>[0]['onAttach']
}) {
  const intl = useIntl()
  const { session, squad, bonds } = day
  const venues = useVenues()
  const teamPages = useTeamPages(session)
  /* One instance for the row, its sheet and the columns: they show and change the same plan. */
  const matchUp = useLiveMatchUp(day)
  const [asked, setAsked] = useState<FillTarget>()
  const deciders = useSessionDeciders(session)

  return (
    <div className="@container/play">
      <div className="grid grid-cols-1 gap-6 @2xl/play:grid-cols-2 @4xl/play:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 @4xl/play:col-span-5">
          <LiveMatch
            key={live.id}
            match={live}
            events={events}
            squad={squad}
            length={session}
            label={<FormattedMessage id="play.match" values={{ number }} />}
            anyone={squad.poolIds}
            deciders={deciders}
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
            onAttach={onAttach}
            place={
              <MatchPlaceLine
                compact
                venues={venues}
                places={sessionPlaces(session)}
                value={placeOfMatch(live, session, venues)}
                onChange={(place) => {
                  void setMatchPlace({ matchId: live.id, place })
                }}
                edit={day.can('session.manage') ? { kind: 'session', session } : undefined}
                testId="live-place"
              />
            }
            after={
              <div className="@2xl/play:hidden">
                <NextRow matchUp={matchUp} squad={squad} bonds={bonds} />
              </div>
            }
          />
          <div className="mx-auto w-full max-w-md @2xl/play:max-w-none">
            <MatchLines
              match={live}
              events={events}
              day={day}
              title={intl.formatMessage({ id: 'dataReview.lines.title' })}
              onAttach={onAttach}
            />
          </div>
          {day.play.matches.every((match) => match.status !== 'finished') ? null : (
            <div className="mx-auto w-full max-w-md @2xl/play:max-w-none">
              <DayMatchesSection day={day} onAttach={onAttach} />
            </div>
          )}
        </div>
        <section
          className="hidden min-w-0 flex-col gap-4 @2xl/play:flex @4xl/play:col-span-4"
          data-testid="next-column"
        >
          <h2 className="font-display text-3xl leading-none uppercase">
            <FormattedMessage id="nextMatch.title" />
          </h2>
          <NextMatchPanel matchUp={matchUp} squad={squad} bonds={bonds} />
          {/* Under the next match until there is room for a column of its own. */}
          <div className="@4xl/play:hidden">
            <OutsideLine
              line={matchUp.line}
              squad={squad}
              resting={matchUp.resting}
              onPick={(playerId) => {
                setAsked({ kind: 'outside', playerId })
              }}
            />
          </div>
        </section>
        <section className="hidden min-w-0 @4xl/play:col-span-3 @4xl/play:block">
          <OutsideLine
            line={matchUp.line}
            squad={squad}
            resting={matchUp.resting}
            onPick={(playerId) => {
              setAsked({ kind: 'outside', playerId })
            }}
          />
        </section>
      </div>
      <FillPlace
        target={asked}
        onClose={() => {
          setAsked(undefined)
        }}
        matchUp={matchUp}
        squad={squad}
      />
    </div>
  )
}

/** What the last result was beyond its score, as a line of its own under it. */
function LastNote({
  result,
  names,
}: {
  result: MatchResult
  names: Record<Side, string>
}) {
  const { decider } = result
  if (decider?.kind === 'shootout' && decider.score !== null && decider.winner !== undefined) {
    return (
      <span className="block text-base font-normal text-text-muted" data-testid="last-result-note">
        <FormattedMessage
          id="shootout.won"
          values={{
            team: names[decider.winner],
            score: scoreText(decider.score),
            style: decider.style,
          }}
        />
      </span>
    )
  }
  return <ResultNote result={result} names={names} className="block text-base" />
}

/** The day's matches already played, under their heading, with what can be done behind a "?". */
function DayMatchesSection(props: Parameters<typeof DayMatches>[0]) {
  const intl = useIntl()
  const title = intl.formatMessage({ id: 'play.day.title' })
  return (
    <section className="flex min-w-0 flex-col gap-2" data-testid="play-day-matches">
      <div className="flex items-center gap-1">
        <h3 className="text-sm font-semibold tracking-wide uppercase">{title}</h3>
        <FieldHelp label={title} help={intl.formatMessage({ id: 'play.day.help' })} />
      </div>
      <DayMatches {...props} />
    </section>
  )
}

/**
 * Step 3: the live match, or setting up the next one from those already played.
 * The rules of a pelada are proposals: nothing starts by itself.
 */
export function PlayStep({ day, onWrap }: { day: SessionDay; onWrap: () => void }) {
  const teamName = useTeamName()
  const { session, play } = day
  const teamPages = useTeamPages(session)
  const live = play.matches.find((match) => match.status === 'live')
  const finished = play.matches.filter((match) => match.status === 'finished')
  const lineMedia = useLineMedia(useSessionMediaScope(session, play))
  const deciders = useSessionDeciders(session)
  const [deciding, setDeciding] = useState(false)

  if (live) {
    return (
      <>
        <LiveDay
          day={day}
          live={live}
          number={finished.length + 1}
          events={play.eventsByMatch.get(live.id) ?? []}
          onAttach={lineMedia.onAttach}
        />
        {lineMedia.sheet}
      </>
    )
  }

  const last = finished.at(-1)
  const lastEvents = last ? (play.eventsByMatch.get(last.id) ?? []) : []
  const lastHome = last && sideStart(last, lastEvents, 'home')
  const lastAway = last && sideStart(last, lastEvents, 'away')
  const lastResult = last && matchResultOf(last, lastEvents)
  const lastScore = lastResult?.score
  const wrap = last ? (
    <Button variant="secondary" size="court" fullWidth onClick={onWrap} data-testid="play-wrap">
      <FormattedMessage id="play.finishSession" />
    </Button>
  ) : null

  /*
   * On a phone one column: the result, the next match, who is outside, the
   * match just played, the end of the day. Where there is room, section 4.4's
   * three columns: the last match, the next one, the line.
   */
  return (
    <div className="@container/play">
      <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-6 @4xl/play:max-w-none @4xl/play:grid-cols-12">
        {/* Before the first match there is no last one: the next match takes the room. */}
        <div
          className={cn(
            'flex min-w-0 flex-col gap-6 @max-4xl/play:contents @4xl/play:col-span-4',
            !last && '@4xl/play:hidden',
          )}
        >
          {lastHome && lastAway && lastResult && lastScore ? (
            <div className="flex min-w-0 flex-col items-center gap-2">
              <p
                role="status"
                className="w-full rounded-2xl border-2 border-text p-4 text-center text-xl font-semibold"
                data-testid="last-result"
              >
                <FormattedMessage
                  id="play.ended"
                  values={{
                    home: teamName(lastHome),
                    homeScore: lastScore.home,
                    awayScore: lastScore.away,
                    away: teamName(lastAway),
                  }}
                />
                <LastNote
                  result={lastResult}
                  names={{ home: teamName(lastHome), away: teamName(lastAway) }}
                />
              </p>
              {/*
               * "Encerrar jogo" is one big button with no question: until the
               * next match starts, a slip is put right here, where the result is.
               */}
              {last.startedAt !== undefined && session.status === 'live' ? (
                <Button
                  variant="ghost"
                  data-testid="play-reopen"
                  onClick={() => {
                    buzz()
                    void reopenMatch({ matchId: last.id })
                  }}
                >
                  <Undo2 aria-hidden="true" className="size-5" />
                  <FormattedMessage id="play.reopen" />
                </Button>
              ) : null}
              {/* A level match nobody settled at the whistle can still be, while the day is live. */}
              {session.status === 'live' &&
              lastScore.home === lastScore.away &&
              lastResult.decider === undefined ? (
                <Button
                  variant="ghost"
                  data-testid="play-decide"
                  onClick={() => {
                    setDeciding(true)
                  }}
                >
                  <Goal aria-hidden="true" className="size-5" />
                  <FormattedMessage id="shootout.decide" />
                </Button>
              ) : null}
              <DecideSheet
                open={deciding}
                onOpenChange={setDeciding}
                match={last}
                events={lastEvents}
                squad={day.squad}
                defaults={deciders.defaults}
              />
            </div>
          ) : null}
          {/*
           * Every match of the day stays at hand, the one just played open: a
           * goal tapped in a hurry gets its scorer here, and an earlier match
           * is one tap from being fixed.
           */}
          {last ? (
            <div className="min-w-0 @max-4xl/play:order-3">
              <DayMatchesSection
                day={day}
                onAttach={lineMedia.onAttach}
                newestFirst
                opened={last.id}
              />
            </div>
          ) : null}
          <div className="hidden @4xl/play:block">
            <DayTableCard table={play.table} sessionId={session.id} pages={teamPages} />
          </div>
        </div>
        {session.status === 'finished' ? (
          <>
            <p className="rounded-2xl border-2 border-text p-4 text-center font-semibold @max-4xl/play:order-1 @4xl/play:col-span-5">
              <FormattedMessage id="play.over" />
            </p>
            <div className="@max-4xl/play:order-4 @4xl/play:col-span-3">{wrap}</div>
          </>
        ) : (
          <NextMatchSetup key={last?.id ?? 'first'} day={day} wrap={wrap} first={!last} />
        )}
      </div>
      {lineMedia.sheet}
    </div>
  )
}
