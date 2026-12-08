import {
  extraTimeOf,
  goalTargetOf,
  matchPlaceAt,
  placeOfMatch,
  sessionPlaces,
  sideNow,
  type Match,
  type MatchEvent,
  type MatchPlace,
} from '@repo/domain'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Stepper } from '@/components/ui/stepper'
import { setMatchPlace, setSessionRules, startSessionMatch, useVenues } from '@/lib/data'
import { DayTableCard } from '../../-shared/day-table'
import { MatchPlaceLine } from '../../../../-shared/places/match-place'
import { FillPlace, type FillTarget } from '../../-shared/next-match/fill-place'
import { NextCard } from '../../-shared/next-match/next-card'
import { NextRow } from '../../-shared/next-match/next-row'
import { NextStep } from '../../-shared/next-match/next-step'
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
import { useTeamName } from '@/lib/team-label'
import { TeamLink, useTeamPages } from '../../-shared/team-link'
import { useSessionDeciders } from '../../-shared/session-deciders'
import { LastMatch } from './last-match'

const usualLengths = [7, 10, 15]
/** What "Outro" starts from when the match had no length. */
const otherLength = 12

/** How long the next match lasts: the session's setting, so every device agrees. */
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

/* The numbers offered at a glance; the rule's own is added when it is not among them. */
const usualGoals = [1, 2, 3, 4]

/**
 * The number of goals the next match is played to: the rule's (the first
 * match's own for the day's first), or another for this match alone, sent
 * with its start. Only where the day's rules have one.
 */
function GoalPicker({
  byRule,
  value,
  onChange,
}: {
  byRule: number
  /** `null`: none for this match. */
  value: number | null
  onChange: (next: number | null) => void
}) {
  const intl = useIntl()
  const options = [...new Set([...usualGoals, byRule])].sort((a, b) => a - b)
  return (
    <Segmented
      label={intl.formatMessage({ id: 'play.goalLimit.next' })}
      value={value === null ? 'none' : String(value)}
      onValueChange={(next) => {
        onChange(next === 'none' ? null : Number(next))
      }}
      options={[
        ...options.map((goals) => ({
          value: String(goals),
          label: intl.formatMessage({ id: 'play.goalLimit.goals' }, { goals }),
        })),
        { value: 'none', label: intl.formatMessage({ id: 'play.goalLimit.free' }) },
      ]}
    />
  )
}

/**
 * Between matches the screen is the next match itself, one tap from the
 * whistle (design/day-teams.md 2). Two cells of the step's grid: the next
 * match and the line.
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
  const [step, setStep] = useState(false)
  const venues = useVenues()
  /* The default until said otherwise, which the server stamps: the common case costs nothing. */
  const [place, setPlace] = useState<MatchPlace>()
  const mayEditPlaces = day.can('session.manage')
  const byRule = goalTargetOf(matchUp.rules, first)
  /* Another number for this match alone; the rule's until picked. */
  const [goals, setGoals] = useState<number | null>()

  return (
    <>
      <div
        className={cn(
          'flex min-w-0 flex-col gap-4 @max-4xl/play:order-1',
          first ? '@4xl/play:col-span-7' : '@4xl/play:col-span-5',
        )}
      >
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
        {/* Above the length on a phone, so starting the obvious match never needs a scroll. */}
        <div className="@4xl/play:order-2">
          <NextCard
            matchUp={matchUp}
            squad={squad}
            onOpen={() => {
              setStep(true)
            }}
            start={{
              pending: starting,
              onStart: () => {
                buzz([30, 50, 30])
                setStarting(true)
                void startSessionMatch({
                  sessionId: session.id,
                  ...matchUp.pair,
                  ...(place === undefined ? {} : { place }),
                  /* What the picker shows is what the match is played to: it says, the server need not guess. */
                  ...(byRule === undefined
                    ? {}
                    : { goalLimit: goals === undefined ? byRule : goals }),
                }).then((started) => {
                  if (started === undefined) setStarting(false)
                })
              },
            }}
          />
        </div>
        <div className="flex flex-col gap-4 @4xl/play:order-1">
          <LengthPicker day={day} />
          {byRule === undefined ? null : (
            <GoalPicker
              byRule={byRule}
              value={goals === undefined ? byRule : goals}
              onChange={setGoals}
            />
          )}
        </div>
      </div>
      <div
        className={cn(
          'flex min-w-0 flex-col gap-6 @max-4xl/play:contents',
          first ? '@4xl/play:col-span-5' : '@4xl/play:col-span-3',
        )}
      >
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
      <NextStep
        open={step}
        onOpenChange={setStep}
        matchUp={matchUp}
        squad={squad}
        bonds={bonds}
        start={{
          place,
          ...(byRule === undefined ? {} : { goalLimit: goals === undefined ? byRule : goals }),
        }}
      />
    </>
  )
}

/** A match being played, and the next one prepared beside it. */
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
  /* One instance for the row, the card and the step: they show and change the same plan. */
  const matchUp = useLiveMatchUp(day)
  const [asked, setAsked] = useState<FillTarget>()
  const [step, setStep] = useState(false)
  const deciders = useSessionDeciders(session)
  const teamName = useTeamName()

  /** What ending level would do, by the day's rules: said on the card that asks. */
  function drawNote(): string | undefined {
    const verdict = matchUp.ifDraw
    switch (verdict?.kind) {
      case undefined:
        return undefined
      case 'leaves': {
        /* The shirt as the match has it: a team made up of the people outside is on no board. */
        const team = (['home', 'away'] as const)
          .map((side) => sideNow(live, events, side))
          .find((row) => row?.id === verdict.teamId)
        return team === undefined
          ? undefined
          : intl.formatMessage({ id: 'decider.level.draw.leaves' }, { team: teamName(team) })
      }
      case 'bothOut':
        return intl.formatMessage({ id: 'decider.level.draw.bothOut' })
      case 'rematch':
        return intl.formatMessage({ id: 'decider.level.draw.rematch' })
      case 'asks':
        /* The rule's own way comes first on the card until it was tried. */
        if (extraTimeOf(events) === undefined && matchUp.rules.draw === 'penalties') {
          return intl.formatMessage({ id: 'decider.level.draw.penalties' })
        }
        if (extraTimeOf(events) === undefined && matchUp.rules.draw === 'goldenGoal') {
          return intl.formatMessage({ id: 'decider.level.draw.goldenGoal' })
        }
        return intl.formatMessage({ id: 'decider.level.draw.asks' })
    }
  }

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
            waiting={matchUp.line.flatMap((row) =>
              row.standing.where === 'playing' ? [] : [row.playerId],
            )}
            deciders={{ ...deciders, note: drawNote() }}
            goalLimit={{ byRule: matchUp.rules.goalLimit !== undefined }}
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
                <NextRow
                  matchUp={matchUp}
                  onOpen={() => {
                    setStep(true)
                  }}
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
          <NextCard
            matchUp={matchUp}
            squad={squad}
            onOpen={() => {
              setStep(true)
            }}
          />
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
      <NextStep open={step} onOpenChange={setStep} matchUp={matchUp} squad={squad} bonds={bonds} />
    </div>
  )
}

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

/** Step 3. The rules of a pelada are proposals: nothing starts by itself. */
export function PlayStep({ day, onWrap }: { day: SessionDay; onWrap: () => void }) {
  const { session, play } = day
  const teamPages = useTeamPages(session)
  const live = play.matches.find((match) => match.status === 'live')
  const finished = play.matches.filter((match) => match.status === 'finished')
  const lineMedia = useLineMedia(useSessionMediaScope(session, play))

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
  const wrap = last ? (
    <Button variant="secondary" size="court" fullWidth onClick={onWrap} data-testid="play-wrap">
      <FormattedMessage id="play.finishSession" />
    </Button>
  ) : null

  /* Where there is room, the three columns of design/dynamic-teams.md 4.4. */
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
          {last ? <LastMatch day={day} match={last} events={lastEvents} /> : null}
          {/* The one just played open: a goal tapped in a hurry gets its scorer here. */}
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
