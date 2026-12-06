import {
  matchPlaceAt,
  scoreOf,
  sessionPlaces,
  sideNow,
  sideStart,
  type Match,
  type MatchEvent,
  type MatchPlace,
  type PlayedMatch,
} from '@repo/domain'
import { Undo2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { reopenMatch, setSessionRules, startSessionMatch, useVenues, useViewer } from '@/lib/data'
import { DayTableCard } from '../../-shared/day-table'
import { MatchPlaceLine } from '../../../../-shared/places/match-place'
import { FillPlace, type FillTarget } from '../../-shared/next-match/fill-place'
import { NextMatchPanel } from '../../-shared/next-match/next-match-panel'
import { CallOut, liveHintOf, NextRow } from '../../-shared/next-match/next-row'
import { OutsideLine } from '../../-shared/next-match/outside-line'
import { useLiveMatchUp } from '../../-shared/match-up/use-live-match-up'
import { type SessionDay } from '../../-shared/use-session-day'
import { buzz } from './buzz'
import { LiveMatch } from './live-match'
import { MatchLines } from './match-lines'
import { useLineMedia } from '../../../../-shared/media/line-media'
import { useSessionMediaScope } from '../../-shared/media-scope'
import { cn } from '@/lib/cn'
import { useTeamName } from '@/lib/team-label'
import { useTeamPages } from '../../-shared/team-link'

const usualLengths = [7, 10, 15]

/** How long the next match lasts. The session's setting, so every device agrees. */
function LengthPicker({ day }: { day: SessionDay }) {
  const intl = useIntl()
  const { id, matchMinutes } = day.session
  const lengths =
    matchMinutes === null || usualLengths.includes(matchMinutes)
      ? usualLengths
      : [...usualLengths, matchMinutes].sort((a, b) => a - b)
  return (
    <Segmented
      label={intl.formatMessage({ id: 'play.length' })}
      value={matchMinutes === null ? 'free' : String(matchMinutes)}
      onValueChange={(value) => {
        void setSessionRules({
          sessionId: id,
          matchMinutes: value === 'free' ? null : Number(value),
        })
      }}
      options={[
        ...lengths.map((minutes) => ({
          value: String(minutes),
          label: intl.formatMessage({ id: 'play.length.minutes' }, { minutes }),
        })),
        { value: 'free', label: intl.formatMessage({ id: 'play.length.free' }) },
      ]}
    />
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
  const viewer = useViewer()
  const matchUp = useLiveMatchUp(day)
  const [starting, setStarting] = useState(false)
  const [asked, setAsked] = useState<FillTarget>()
  const venues = useVenues()
  /* The default until said otherwise, which the server stamps: the common case costs nothing. */
  const [place, setPlace] = useState<MatchPlace>()

  return (
    <>
      <div
        className={cn(
          'flex min-w-0 flex-col gap-4 @max-4xl/play:order-1',
          first ? '@4xl/play:col-span-7' : '@4xl/play:col-span-5',
        )}
      >
        <h2 className="font-display text-4xl leading-none uppercase">
          <FormattedMessage id="play.pick" />
        </h2>
        <Button
          size="court"
          fullWidth
          pending={starting}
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
          <FormattedMessage id="play.start" />
        </Button>
        {/* Above the lineups on a phone, so starting the obvious match never needs a scroll. */}
        <div className="flex flex-col gap-4 @4xl/play:order-1">
          <LengthPicker day={day} />
          <MatchPlaceLine
            venues={venues}
            places={sessionPlaces(session)}
            value={place ?? matchPlaceAt(session.venueId, session.courtId)}
            onChange={setPlace}
            testId="play-place"
          />
        </div>
        <CallOut
          line={matchUp.line}
          viewerId={viewer.playerId}
          shown={matchUp.shown}
          resting={matchUp.resting}
        />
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
  finished,
  onAttach,
}: {
  day: SessionDay
  live: Match
  number: number
  events: readonly MatchEvent[]
  finished: readonly PlayedMatch[]
  onAttach: Parameters<typeof MatchLines>[0]['onAttach']
}) {
  const intl = useIntl()
  const { session, squad, bonds } = day
  const viewer = useViewer()
  /* One instance for the row, its sheet and the columns: they show and change the same plan. */
  const matchUp = useLiveMatchUp(day)
  const [asked, setAsked] = useState<FillTarget>()
  const home = sideNow(live, events, 'home')
  const away = sideNow(live, events, 'away')
  const now = home && away ? { home, away } : undefined
  const hint = useMemo(() => liveHintOf(finished, now ? [now.home, now.away] : []), [finished, now])
  const panelUp = hint === undefined ? matchUp : { ...matchUp, hint }

  return (
    <div className="@container/play">
      <div className="grid grid-cols-1 gap-6 @2xl/play:grid-cols-2 @4xl/play:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 @4xl/play:col-span-5">
          <LiveMatch
            key={live.id}
            session={session}
            match={live}
            number={number}
            events={events}
            squad={squad}
            after={
              <div className="@2xl/play:hidden">
                <NextRow
                  matchUp={matchUp}
                  squad={squad}
                  bonds={bonds}
                  viewerId={viewer.playerId}
                  now={now}
                  hint={hint}
                />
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
        </div>
        <section
          className="hidden min-w-0 flex-col gap-4 @2xl/play:flex @4xl/play:col-span-4"
          data-testid="next-column"
        >
          <h2 className="font-display text-3xl leading-none uppercase">
            <FormattedMessage id="nextMatch.title" />
          </h2>
          <CallOut
            line={matchUp.line}
            viewerId={viewer.playerId}
            shown={matchUp.shown}
            now={now}
            resting={matchUp.resting}
          />
          <NextMatchPanel matchUp={panelUp} squad={squad} bonds={bonds} />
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

/**
 * Step 3: the live match, or setting up the next one from those already played.
 * The rules of a pelada are proposals: nothing starts by itself.
 */
export function PlayStep({ day, onWrap }: { day: SessionDay; onWrap: () => void }) {
  const teamName = useTeamName()
  const intl = useIntl()
  const { session, play } = day
  const teamPages = useTeamPages(session)
  const live = play.matches.find((match) => match.status === 'live')
  const finished = play.matches.filter((match) => match.status === 'finished')
  const lineMedia = useLineMedia(useSessionMediaScope(session, play))
  const played = useMemo<PlayedMatch[]>(
    () =>
      play.matches
        .filter((match) => match.status === 'finished')
        .map((match) => ({ match, events: play.eventsByMatch.get(match.id) ?? [] })),
    [play.matches, play.eventsByMatch],
  )

  if (live) {
    return (
      <>
        <LiveDay
          day={day}
          live={live}
          number={finished.length + 1}
          events={play.eventsByMatch.get(live.id) ?? []}
          finished={played}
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
  const lastScore = last && scoreOf(last, lastEvents)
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
          {lastHome && lastAway && lastScore ? (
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
            </div>
          ) : null}
          {/* The match just played stays at hand: a goal tapped in a hurry gets its scorer here. */}
          {last ? (
            <div className="min-w-0 @max-4xl/play:order-3">
              <MatchLines
                match={last}
                events={lastEvents}
                day={day}
                title={intl.formatMessage({ id: 'match.title' }, { number: finished.length })}
                onAttach={lineMedia.onAttach}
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
