import { matchPlaceAt, scoreOf, sessionPlaces, sideStart, type MatchPlace } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { setSessionRules, startSessionMatch, useVenues } from '@/lib/data'
import { MatchPlaceLine } from '../../../../-shared/places/match-place'
import { FillPlace, type FillTarget } from '../../-shared/next-match/fill-place'
import { NextMatchPanel } from '../../-shared/next-match/next-match-panel'
import { OutsideLine } from '../../-shared/next-match/outside-line'
import { useMatchUp } from '../../-shared/match-up/use-match-up'
import { type SessionDay } from '../../-shared/use-session-day'
import { buzz } from './buzz'
import { LiveMatch } from './live-match'
import { MatchLines } from './match-lines'
import { useLineMedia } from '../../../../-shared/media/line-media'
import { useSessionMediaScope } from '../../-shared/media-scope'
import { useTeamName } from '@/lib/team-label'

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
 * both sides and who is outside.
 */
function NextMatchSetup({ day }: { day: SessionDay }) {
  const { session, play, squad, bonds } = day
  const matchUp = useMatchUp({ session, play, squad, bonds, mode: 'live' })
  const [starting, setStarting] = useState(false)
  const [asked, setAsked] = useState<FillTarget>()
  const venues = useVenues()
  /* The default until said otherwise, which the server stamps: the common case costs nothing. */
  const [place, setPlace] = useState<MatchPlace>()

  return (
    <div className="grid grid-cols-1 gap-4 @4xl/play:grid-cols-5 @4xl/play:gap-6">
      <div className="flex min-w-0 flex-col gap-4 @4xl/play:col-span-3">
        <h2 className="font-display text-4xl leading-none uppercase">
          <FormattedMessage id="play.pick" />
        </h2>
        <Button
          size="court"
          fullWidth
          pending={starting}
          data-testid="play-start"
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
        {/* Above the lineups, so starting the obvious match never needs a scroll. */}
        <LengthPicker day={day} />
        <MatchPlaceLine
          venues={venues}
          places={sessionPlaces(session)}
          value={place ?? matchPlaceAt(session.venueId, session.courtId)}
          onChange={setPlace}
          testId="play-place"
        />
        <NextMatchPanel matchUp={matchUp} squad={squad} bonds={bonds} />
      </div>
      {/* One row on a phone at the pitch; a column of its own where there is room. */}
      <div className="min-w-0 @4xl/play:hidden">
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
      <div className="hidden min-w-0 @4xl/play:col-span-2 @4xl/play:block">
        <OutsideLine
          line={matchUp.line}
          squad={squad}
          resting={matchUp.resting}
          onPick={(playerId) => {
            setAsked({ kind: 'outside', playerId })
          }}
        />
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
  const { session, play, squad } = day
  const live = play.matches.find((match) => match.status === 'live')
  const finished = play.matches.filter((match) => match.status === 'finished')
  const lineMedia = useLineMedia(useSessionMediaScope(session, play))

  if (live) {
    const events = play.eventsByMatch.get(live.id) ?? []
    return (
      <div className="flex flex-col gap-6">
        <LiveMatch
          key={live.id}
          session={session}
          match={live}
          number={finished.length + 1}
          events={events}
          squad={squad}
        />
        <div className="mx-auto w-full max-w-md md:max-w-3xl">
          <MatchLines
            match={live}
            events={events}
            day={day}
            title={intl.formatMessage({ id: 'dataReview.lines.title' })}
            onAttach={lineMedia.onAttach}
          />
        </div>
        {lineMedia.sheet}
      </div>
    )
  }

  const last = finished.at(-1)
  const lastEvents = last ? (play.eventsByMatch.get(last.id) ?? []) : []
  const lastHome = last && sideStart(last, lastEvents, 'home')
  const lastAway = last && sideStart(last, lastEvents, 'away')
  const lastScore = last && scoreOf(last, lastEvents)

  return (
    <div className="@container/play mx-auto flex w-full max-w-xl flex-col gap-6 xl:max-w-5xl">
      {lastHome && lastAway && lastScore ? (
        <p
          role="status"
          className="rounded-2xl border-2 border-text p-4 text-center text-xl font-semibold"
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
      ) : null}
      {session.status === 'finished' ? (
        <p className="rounded-2xl border-2 border-text p-4 text-center font-semibold">
          <FormattedMessage id="play.over" />
        </p>
      ) : (
        <NextMatchSetup key={last?.id ?? 'first'} day={day} />
      )}
      {/* The match just played stays at hand: a goal tapped in a hurry gets its scorer here. */}
      {last ? (
        <MatchLines
          match={last}
          events={lastEvents}
          day={day}
          title={intl.formatMessage({ id: 'match.title' }, { number: finished.length })}
          onAttach={lineMedia.onAttach}
        />
      ) : null}
      {lineMedia.sheet}
      {last ? (
        <Button variant="secondary" size="court" fullWidth onClick={onWrap} data-testid="play-wrap">
          <FormattedMessage id="play.finishSession" />
        </Button>
      ) : null}
    </div>
  )
}
