import { sides, type PlayerId, type Score, type Side, type TeamSheet } from '@repo/domain'
import { CircleHelp, Undo2, Volleyball, X } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { control } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { teamPicture } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'
import { LookIcon, type Look } from '../../../../-shared/match/event-look'
import { ScoreSides } from '../../../../-shared/match/score-sides'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { nameOf, type Squad } from '../../../../-shared/use-squad'

/*
 * The score of a match entered afterwards, and who scored.
 *
 * There is one list of goals and the score is its count, so the two can never
 * disagree: tapping a player adds a goal, the plus adds one with no author,
 * and a goal with no author is the first to take a name tapped later (the
 * score is often known before who scored).
 */

/**
 * One goal with a name: who scored it for `side`, or with `own` who of the
 * other side put it in their own net, and the minute when someone says it.
 * The minute is never filled in by itself: a match recorded afterwards had no
 * clock.
 */
type NamedGoal = {
  id: number
  /** The side the goal counts for. */
  side: Side
  playerId: PlayerId
  own: boolean
  minute: number | null
}

/** The goal entered last, which the line under the score offers a minute for. */
type Latest = { kind: 'named'; id: number } | { kind: 'unnamed'; side: Side }

type Entry = {
  /** In the order they were tapped, both sides together. */
  named: readonly NamedGoal[]
  /** Goals nobody was named for. */
  unnamed: Record<Side, number>
  latest: Latest | undefined
  nextId: number
}

/** Who a goal of each side can be given to. */
export type People = Record<Side, readonly PlayerId[]>

/** A goal as `recordMatch` takes it. */
type RecordedGoal = {
  teamId: string
  scorerId?: string
  ownGoal?: true
  minute?: number
  extraTime?: true
}

/** The highest minute a goal can be given, as `MatchMinute` allows. */
const lastMinute = 240
const mostGoals = 50

const nothing: Entry = {
  named: [],
  unnamed: { home: 0, away: 0 },
  latest: undefined,
  nextId: 1,
}

function otherSide(side: Side): Side {
  return side === 'home' ? 'away' : 'home'
}

/**
 * Changing who played never changes the score: a goal whose scorer is no
 * longer on that side stays, as a goal with no author.
 */
function settle(entry: Entry, people: People): Entry {
  const allowed = { home: new Set(people.home), away: new Set(people.away) }
  const kept = entry.named.filter((goal) =>
    allowed[goal.own ? otherSide(goal.side) : goal.side].has(goal.playerId),
  )
  if (kept.length === entry.named.length) return entry
  const unnamed = { ...entry.unnamed }
  for (const goal of entry.named) {
    if (!kept.includes(goal)) unnamed[goal.side] += 1
  }
  return { ...entry, named: kept, unnamed }
}

export function useScoreEntry(people: People) {
  const [stored, setStored] = useState(nothing)
  const entry = settle(stored, people)

  function change(next: (current: Entry) => Entry): void {
    setStored((current) => next(settle(current, people)))
  }
  function namedFor(side: Side): NamedGoal[] {
    return entry.named.filter((goal) => goal.side === side)
  }

  return {
    named: entry.named,
    namedFor,
    unnamed: entry.unnamed,
    score: {
      home: namedFor('home').length + entry.unnamed.home,
      away: namedFor('away').length + entry.unnamed.away,
    },
    latest: entry.latest,
    /** A goal for `side`: by one of its players, or with `own` by one of the other side's. */
    add(side: Side, playerId: PlayerId, own: boolean): void {
      change((current) => ({
        named: [...current.named, { id: current.nextId, side, playerId, own, minute: null }],
        /* A goal that was waiting for a name takes this one. */
        unnamed: { ...current.unnamed, [side]: Math.max(0, current.unnamed[side] - 1) },
        latest: { kind: 'named', id: current.nextId },
        nextId: current.nextId + 1,
      }))
    },
    /** The score as typed: only the goals with no author come and go. */
    setScore(side: Side, value: number): void {
      change((current) => {
        const named = current.named.filter((goal) => goal.side === side).length
        const unnamed = Math.max(0, value - named)
        return {
          ...current,
          unnamed: { ...current.unnamed, [side]: unnamed },
          latest: unnamed > current.unnamed[side] ? { kind: 'unnamed', side } : current.latest,
        }
      })
    },
    remove(id: number): void {
      change((current) => ({
        ...current,
        named: current.named.filter((goal) => goal.id !== id),
      }))
    },
    setMinute(id: number, minute: number | null): void {
      change((current) => ({
        ...current,
        named: current.named.map((goal) => (goal.id === id ? { ...goal, minute } : goal)),
      }))
    },
    /**
     * For `recordMatch`: the named goals in the order they were tapped, then
     * the rest. `extra`: that many of each side's goals were scored in extra
     * time, the goals with no author first, then the named ones entered last.
     */
    goals(teams: Record<Side, Pick<TeamSheet, 'id'>>, extra?: Score): RecordedGoal[] {
      const unnamedExtra = {
        home: Math.min(extra?.home ?? 0, entry.unnamed.home),
        away: Math.min(extra?.away ?? 0, entry.unnamed.away),
      }
      const namedLeft = {
        home: (extra?.home ?? 0) - unnamedExtra.home,
        away: (extra?.away ?? 0) - unnamedExtra.away,
      }
      const flagged = new Set<number>()
      for (const goal of [...entry.named].reverse()) {
        if (namedLeft[goal.side] <= 0) continue
        flagged.add(goal.id)
        namedLeft[goal.side] -= 1
      }
      return [
        ...entry.named.map((goal) => ({
          teamId: teams[goal.side].id,
          scorerId: goal.playerId,
          ...(goal.own ? { ownGoal: true as const } : {}),
          ...(goal.minute === null ? {} : { minute: goal.minute }),
          ...(flagged.has(goal.id) ? { extraTime: true as const } : {}),
        })),
        ...sides.flatMap((side) =>
          Array.from({ length: entry.unnamed[side] }, (_, index) => ({
            teamId: teams[side].id,
            ...(index < unnamedExtra[side] ? { extraTime: true as const } : {}),
          })),
        ),
      ]
    },
  }
}

export type ScoreEntryState = ReturnType<typeof useScoreEntry>

/**
 * The score on top, pinned while the rest scrolls, with the goal entered last
 * right under it, where its minute can be given or ignored. Below, each
 * team's players to tap and its goals in order: side by side where there is
 * room, one team at a time on a phone, switched from the score itself.
 *
 * With nobody to name (no lineup and nobody marked present) it is the score
 * alone.
 */
export function ScoreEntry({
  entry,
  teams,
  people,
  squad,
}: {
  entry: ScoreEntryState
  teams: Record<Side, TeamSheet>
  people: People
  squad: Squad
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const [shown, setShown] = useState<Side>('home')
  const named = people.home.length > 0 || people.away.length > 0

  function scoreOf(side: Side) {
    const team = teams[side]
    const name = teamName(team)
    return {
      name,
      colours: team.colours,
      picture: teamPicture(team),
      value: entry.score[side],
      /* A goal with a name leaves by its own button, never by the minus. */
      min: entry.namedFor(side).length,
      max: mostGoals,
      decreaseLabel: intl.formatMessage({ id: 'record.less' }, { team: name }),
      increaseLabel: intl.formatMessage({ id: 'record.more' }, { team: name }),
      testId: `record-${side}`,
    }
  }

  return (
    <div className="flex flex-col gap-3" data-testid="score-entry">
      <div className="sticky -top-4 z-10 flex flex-col gap-2 bg-surface py-2">
        <ScoreSides
          label={intl.formatMessage({ id: 'match.score' })}
          home={scoreOf('home')}
          away={scoreOf('away')}
          onChange={(side, value) => {
            entry.setScore(side, value)
          }}
          shown={
            named
              ? {
                  label: intl.formatMessage({ id: 'record.shown' }),
                  value: shown,
                  onChange: setShown,
                }
              : undefined
          }
        />
        {named ? <LatestGoal entry={entry} teams={teams} squad={squad} /> : null}
      </div>
      {named ? (
        <div className="grid grid-cols-1 items-start gap-x-6 @xl:grid-cols-2">
          {sides.map((side) => (
            <SideColumn
              key={side}
              side={side}
              shown={shown === side}
              entry={entry}
              teams={teams}
              people={people}
              squad={squad}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

/**
 * The goal entered last, always in the same place and of the same height, so
 * nothing under a finger moves when a goal is added: a hint until there is
 * one, then who scored, a box for the minute and a way back.
 */
function LatestGoal({
  entry,
  teams,
  squad,
}: {
  entry: ScoreEntryState
  teams: Record<Side, TeamSheet>
  squad: Squad
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { latest } = entry
  const goal =
    latest?.kind === 'named' ? entry.named.find((row) => row.id === latest.id) : undefined
  const loose =
    latest?.kind === 'unnamed' && entry.unnamed[latest.side] > 0 ? latest.side : undefined

  return (
    <div
      className="flex min-h-11 items-center gap-2 rounded-xl bg-surface-muted pr-1 pl-3 text-sm"
      data-testid="record-latest"
    >
      {goal === undefined ? null : <LookIcon look={lookOf(goal)} size="sm" />}
      <p
        role="status"
        className={cn(
          'min-w-0 flex-1 py-1',
          goal === undefined && loose === undefined ? 'text-text-muted' : 'font-semibold',
        )}
      >
        {goal !== undefined ? (
          goal.own ? (
            <FormattedMessage
              id="record.latest.own"
              values={{ name: nameOf(squad, goal.playerId), team: teamName(teams[goal.side]) }}
            />
          ) : (
            <FormattedMessage
              id="record.latest.goal"
              values={{ name: nameOf(squad, goal.playerId) }}
            />
          )
        ) : loose !== undefined ? (
          <FormattedMessage id="record.latest.unknown" values={{ team: teamName(teams[loose]) }} />
        ) : (
          <FormattedMessage id="record.hint" />
        )}
      </p>
      {goal === undefined ? null : (
        <MinuteBox
          name={nameOf(squad, goal.playerId)}
          value={goal.minute}
          testId="record-latest-minute"
          onChange={(minute) => {
            entry.setMinute(goal.id, minute)
          }}
        />
      )}
      {goal === undefined && loose === undefined ? null : (
        <IconButton
          label={intl.formatMessage({ id: 'record.latest.undo' })}
          data-testid="record-latest-undo"
          onClick={() => {
            if (goal !== undefined) entry.remove(goal.id)
            else if (loose !== undefined) entry.setScore(loose, entry.score[loose] - 1)
          }}
        >
          <Undo2 aria-hidden="true" className="size-4" />
        </IconButton>
      )}
    </div>
  )
}

function lookOf(goal: NamedGoal): Look {
  return goal.own ? { type: 'ownGoal' } : { type: 'goal', penalty: false }
}

const chip =
  'inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border text-sm font-semibold transition-transform active:scale-95'

/** One team: its players to tap, then its goals in the order they were entered. */
function SideColumn({
  side,
  shown,
  entry,
  teams,
  people,
  squad,
}: {
  side: Side
  /** The team a narrow container shows; a wide one shows both. */
  shown: boolean
  entry: ScoreEntryState
  teams: Record<Side, TeamSheet>
  people: People
  squad: Squad
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  /* The next tap here is an own goal: it counts for the other team. One at a time, they are rare. */
  const [own, setOwn] = useState(false)
  const team = teamName(teams[side])
  const against = teamName(teams[otherSide(side)])
  const goals = entry.namedFor(side)
  const unnamed = entry.unnamed[side]

  return (
    <section
      aria-label={team}
      className={cn('min-w-0 flex-col gap-3', shown ? 'flex' : 'hidden @xl:flex')}
      data-testid={`record-side-${side}`}
    >
      <ul className="flex flex-wrap gap-1.5">
        {people[side].map((id) => {
          const count = goals.filter((goal) => !goal.own && goal.playerId === id).length
          const person = squad.byId.get(id)
          return (
            <li key={id} className="max-w-full">
              <button
                type="button"
                data-testid={`record-scorer-${side}-${id}`}
                className={cn(
                  chip,
                  'py-1 pr-3 pl-1',
                  own
                    ? 'border-danger text-danger'
                    : count > 0
                      ? 'border-action bg-action text-on-action'
                      : 'border-border text-text hover:bg-surface-muted',
                )}
                onClick={() => {
                  if (own) entry.add(otherSide(side), id, true)
                  else entry.add(side, id, false)
                  setOwn(false)
                }}
              >
                {person === undefined ? null : (
                  <PlayerAvatar player={person.player} size="sm" zoomable={false} />
                )}
                <span className="min-w-0 truncate">{nameOf(squad, id)}</span>
                {count > 0 && !own ? (
                  <span className="tabular-nums">
                    {count}
                    <span className="sr-only">
                      <FormattedMessage id="record.chip.goals" values={{ count }} />
                    </span>
                  </span>
                ) : null}
              </button>
            </li>
          )
        })}
        <li>
          <button
            type="button"
            data-testid={`record-unknown-${side}`}
            disabled={entry.score[side] >= mostGoals}
            className={cn(
              chip,
              'border-dashed border-border px-3 text-text hover:bg-surface-muted',
            )}
            onClick={() => {
              entry.setScore(side, entry.score[side] + 1)
              setOwn(false)
            }}
          >
            <CircleHelp aria-hidden="true" className="size-4" />
            <FormattedMessage id="record.unknown" />
            <span className="sr-only">{team}</span>
          </button>
        </li>
        {people[side].length === 0 ? null : (
          <li>
            <button
              type="button"
              aria-pressed={own}
              data-testid={`record-own-${side}`}
              className={cn(
                chip,
                'px-3',
                own
                  ? 'border-danger bg-surface-muted text-danger'
                  : 'border-dashed border-border text-text hover:bg-surface-muted',
              )}
              onClick={() => {
                setOwn(!own)
              }}
            >
              <Volleyball aria-hidden="true" className="size-4 text-danger" />
              <FormattedMessage id="event.ownGoal" />
              <span className="sr-only">{team}</span>
            </button>
          </li>
        )}
      </ul>
      {own ? (
        <p role="status" className="text-sm font-semibold text-danger">
          <FormattedMessage id="record.own.hint" values={{ team: against }} />
        </p>
      ) : null}
      {goals.length === 0 && unnamed === 0 ? null : (
        <ol
          aria-label={intl.formatMessage({ id: 'record.goals' }, { team })}
          className="flex flex-col border-t border-border pt-1"
          data-testid={`record-goals-${side}`}
        >
          {goals.map((goal) => {
            const name = nameOf(squad, goal.playerId)
            const person = squad.byId.get(goal.playerId)
            return (
              <li key={goal.id} className="flex min-h-12 items-center gap-2">
                {person === undefined ? null : (
                  <PlayerAvatar player={person.player} size="sm" zoomable={false} />
                )}
                <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
                  {goal.own ? <LookIcon look={lookOf(goal)} size="sm" /> : null}
                  <span className="min-w-0 truncate">
                    {goal.own ? <FormattedMessage id="record.goal.own" values={{ name }} /> : name}
                  </span>
                </span>
                <MinuteBox
                  name={name}
                  value={goal.minute}
                  testId={`record-goal-minute-${String(goal.id)}`}
                  onChange={(minute) => {
                    entry.setMinute(goal.id, minute)
                  }}
                />
                <IconButton
                  label={intl.formatMessage({ id: 'record.goal.remove' }, { name })}
                  data-testid={`record-goal-remove-${String(goal.id)}`}
                  onClick={() => {
                    entry.remove(goal.id)
                  }}
                >
                  <X aria-hidden="true" className="size-4" />
                </IconButton>
              </li>
            )
          })}
          {/* However many, the goals with no author are one line: a 5 x 3 typed in is not eight rows. */}
          {unnamed === 0 ? null : (
            <li className="flex min-h-12 items-center gap-2" data-testid={`record-unnamed-${side}`}>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-text-muted">
                <CircleHelp aria-hidden="true" className="size-4" />
              </span>
              <span className="min-w-0 flex-1 text-sm text-text-muted">
                <FormattedMessage id="record.unknown.count" values={{ count: unnamed }} />
              </span>
              <IconButton
                label={intl.formatMessage({ id: 'record.unknown.remove' }, { team })}
                onClick={() => {
                  entry.setScore(side, entry.score[side] - 1)
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </IconButton>
            </li>
          )}
        </ol>
      )}
    </section>
  )
}

/**
 * The minute of one goal, typed. Empty, it is not known, and nothing needs
 * it. It never takes focus by itself: the next tap is usually another goal.
 */
function MinuteBox({
  name,
  value,
  testId,
  onChange,
}: {
  name: string
  value: number | null
  testId: string
  onChange: (minute: number | null) => void
}) {
  const intl = useIntl()
  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      maxLength={3}
      aria-label={intl.formatMessage({ id: 'record.goal.minute' }, { name })}
      placeholder={intl.formatMessage({ id: 'record.goal.minute.placeholder' })}
      value={value === null ? '' : String(value)}
      data-testid={testId}
      className={cn(control, 'h-11 w-16 shrink-0 px-2 text-center text-sm tabular-nums md:h-9')}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, '')
        onChange(digits === '' ? null : Math.min(lastMinute, Math.max(1, Number(digits))))
      }}
    />
  )
}
