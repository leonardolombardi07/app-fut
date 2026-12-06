import {
  fullName,
  PostponeReason,
  abandonmentOf,
  allowedGameDays,
  gameDayProblem,
  clashesOf,
  matchEdits,
  planOf,
  scoreOf,
  slotsOf,
  stageOfMatch,
  suspendedIn,
  walkoverOf,
  type Court,
  type Match,
  type MatchPlan,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CalendarX2, CloudLightning, Flag, Play, RotateCcw, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useFormat } from '@/lib/format'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClass } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { Menu, MenuGroup, MenuItem } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { discardMatch, planGames, recordWalkover, restoreGame } from '@/lib/data'
import { ClashText } from '@/lib/competition/clash-text'
import { tieSettledBy } from '@/lib/competition/tie-of'
import { gameResultOf, ResultNote } from '@/lib/match-result'
import { type Championship } from '@/lib/competition/use-championship'
import { usePlayers } from '@/lib/data'
import { AbandonPanel } from './abandon-panel'
import { Decider } from './decider'
import { TeamMark } from './team-mark'
import { GameHiring } from './game-hiring'
import { fromLocal, localDay, localTime } from '@/lib/local-time'
import { dot, scoreText, versus } from '@/lib/punctuation'
import { teamNameById, type TeamNamer, useTeamName } from '@/lib/team-label'

/**
 * Everything about one game, for an organizer: when and where, between whom,
 * postponing, W.O., what decides a level tie, and taking it out or back. Each
 * change applies at once; a field that cannot change says why. The game itself
 * is played on its page, which this sheet leads to.
 */
export function GameSheet({
  championship,
  matchId,
  courts,
  onClose,
  dated = true,
}: {
  championship: Championship
  matchId: Match['id'] | undefined
  courts: readonly Court[]
  onClose: () => void
  /** Whether the day and time are here: a game's page moves its date in a sheet of its own (C13.8). */
  dated?: boolean
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const match = championship.matches.find((row) => row.id === matchId)
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={match !== undefined}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      size="wide"
      title={intl.formatMessage({ id: 'game.sheet' })}
      {...(match ? { description: describe(teamName, championship, match) } : {})}
      footer={match ? gameFooter(championship, match) : undefined}
    >
      {match ? (
        <GameBody
          championship={championship}
          match={match}
          courts={courts}
          onClose={onClose}
          dated={dated}
        />
      ) : null}
    </Sheet>
  )
}

function describe(teamName: TeamNamer, championship: Championship, match: Match): string {
  const home = teamNameById(teamName, championship.teams, match.homeTeamId)
  const away = teamNameById(teamName, championship.teams, match.awayTeamId)
  return `${home} ${versus} ${away}`
}

function GameBody({
  championship,
  match,
  courts,
  onClose,
  dated,
}: {
  championship: Championship
  match: Match
  courts: readonly Court[]
  dated: boolean
  /** Leaving for the game's page closes the sheet, also when it is that page that opened it. */
  onClose: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const teamName = useTeamName()
  const { competition, teams, events, view } = championship
  const log = events.get(match.id) ?? []
  const played = championship.played(match)
  const edits = matchEdits(competition, match, played)
  const plan = planOf(match)
  const stage = stageOfMatch(competition, match)
  const home = teams.get(match.homeTeamId)
  const away = teams.get(match.awayTeamId)
  const homeName = home === undefined ? '' : teamName(home)
  const awayName = away === undefined ? '' : teamName(away)
  const outcome = view.outcomes.get(match.id)
  const result = outcome === 'annulled' ? undefined : outcome
  const [day, setDay] = useState(() =>
    match.scheduledAt ? localDay(new Date(match.scheduledAt)) : '',
  )
  const [time, setTime] = useState(() =>
    match.scheduledAt ? localTime(new Date(match.scheduledAt)) : '',
  )

  const clashes =
    clashesOf(slotsOf(championship.matches, competition.matchMinutes), competition).get(match.id) ??
    []

  const abandoned = abandonmentOf(log)
  const stoppedAt = log
    .flatMap((event) => (event.type === 'abandoned' && event.minute ? [event.minute] : []))
    .at(-1)
  const players = usePlayers()
  const suspended =
    match.status === 'scheduled'
      ? suspendedIn(championship.suspensions, championship.matches, events, match).map(
          (row) => fullName(players.get(row.playerId)) ?? '',
        )
      : []
  /* A game that started can stop before its end; a decided one can be decided again. */
  const mayAbandon =
    competition.status !== 'finished' &&
    match.status !== 'discarded' &&
    walkoverOf(log) === undefined &&
    (match.status === 'live' || match.status === 'finished' || abandoned !== undefined)

  function change(after: Partial<MatchPlan>) {
    void planGames({
      competitionId: competition.id,
      plans: [{ matchId: match.id, after: { ...plan, ...after } }],
    })
  }

  function schedule(nextDay: string, nextTime: string): void {
    const at = fromLocal(nextDay, nextTime)
    /* A day outside the championship's dates is said under the field, never sent. */
    if (at && gameDayProblem(competition, nextDay) === undefined) {
      change({ scheduledAt: at, postponed: null })
    }
  }
  const allowed = allowedGameDays(competition)
  const dayProblem = day === '' ? undefined : gameDayProblem(competition, day)

  const teamOptions = competition.teams.map((team) => ({
    value: team.id,
    label: teamName(team),
    media: <TeamMark team={team} />,
  }))

  return (
    <div className="flex flex-col gap-5" data-testid="game-sheet">
      <div className="flex items-center gap-2 text-sm text-text-muted">
        {stage ? <span>{stage.name}</span> : null}
        {match.context.kind === 'competition' ? (
          <span>
            {dot}
            <FormattedMessage id="competition.round" values={{ round: match.context.round }} />
          </span>
        ) : null}
        <span className="ml-auto flex gap-1">
          {match.status === 'live' ? (
            <Badge tone="positive">
              <FormattedMessage id="competition.match.live" />
            </Badge>
          ) : null}
          {result?.absent ? (
            <Badge tone="warning">
              <FormattedMessage id="game.walkover" />
            </Badge>
          ) : null}
          {match.status === 'discarded' ? (
            <Badge>
              <FormattedMessage id="game.discarded" />
            </Badge>
          ) : null}
          {abandoned ? (
            <Badge tone="warning">
              <FormattedMessage id="game.abandoned.short" />
            </Badge>
          ) : null}
        </span>
      </div>

      <p className="flex items-center justify-center gap-4 text-center" data-testid="game-score">
        <span className="flex min-w-0 flex-1 items-center justify-end gap-2 font-semibold">
          <span className="truncate">{homeName}</span>
          <TeamMark team={home} />
        </span>
        <span className="font-display text-6xl leading-none tabular-nums">
          {result
            ? scoreText(result)
            : match.status === 'live'
              ? scoreText(scoreOf(match, log))
              : versus}
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
          <TeamMark team={away} />
          <span className="truncate">{awayName}</span>
        </span>
      </p>
      {result && result.absent === undefined ? (
        <ResultNote
          result={gameResultOf(match, log, tieSettledBy(view, match.id))}
          names={{ home: homeName, away: awayName }}
          tie={tieSettledBy(view, match.id)}
          className="-mt-2 text-center"
        />
      ) : null}

      {outcome === 'annulled' ? (
        <p role="status" className="rounded-xl bg-surface-muted p-3 text-sm">
          <FormattedMessage id="game.annulled.why" />
        </p>
      ) : null}
      {abandoned ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl bg-surface-muted p-3 text-sm"
          data-testid="game-abandoned"
        >
          <CloudLightning aria-hidden="true" className="size-4 shrink-0" />
          <FormattedMessage
            id="game.abandoned"
            values={{
              decision: abandoned,
              minute: stoppedAt === undefined ? 'unknown' : String(stoppedAt),
            }}
          />
        </p>
      ) : null}
      {suspended.length > 0 ? (
        <p
          role="status"
          className="rounded-xl border border-warning p-3 text-sm"
          data-testid="game-suspended"
        >
          <FormattedMessage
            id="game.suspended"
            values={{ players: intl.formatList(suspended, { type: 'conjunction' }) }}
          />
        </p>
      ) : null}

      <GameHiring competition={competition} match={match} />

      {/* When and where */}
      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="game.when" />
        </h3>
        {edits.has('schedule') ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {dated ? (
              <>
                <TextField
                  type="date"
                  label={intl.formatMessage({ id: 'game.day' })}
                  value={day}
                  min={allowed.min}
                  max={allowed.max}
                  {...(dayProblem === undefined
                    ? {}
                    : {
                        error: intl.formatMessage(
                          { id: 'championship.dates.dayOutside' },
                          {
                            start: format.date(`${allowed.min}T12:00:00`),
                            end: format.date(`${allowed.max}T12:00:00`),
                          },
                        ),
                      })}
                  data-testid="game-day"
                  onChange={(event) => {
                    setDay(event.target.value)
                    schedule(event.target.value, time || '20:00')
                  }}
                />
                <TextField
                  type="time"
                  label={intl.formatMessage({ id: 'game.time' })}
                  value={time}
                  step={300}
                  data-testid="game-time"
                  onChange={(event) => {
                    setTime(event.target.value)
                  }}
                  onBlur={() => {
                    if (day && time) schedule(day, time)
                  }}
                />
              </>
            ) : null}
            <Combobox
              label={intl.formatMessage({ id: 'game.court' })}
              value={plan.courtId ?? ''}
              data-testid="game-court"
              options={[
                { value: '', label: intl.formatMessage({ id: 'game.court.none' }) },
                ...courts.map((court) => ({ value: court.id, label: court.name })),
              ]}
              onValueChange={(next) => {
                const court = courts.find((row) => row.id === next)
                change({ courtId: court?.id ?? null })
              }}
            />
            {competition.referees.length > 0 ? (
              <Combobox
                label={intl.formatMessage({ id: 'game.referee' })}
                value={plan.refereeId ?? ''}
                data-testid="game-referee"
                options={[
                  { value: '', label: intl.formatMessage({ id: 'game.referee.none' }) },
                  ...competition.referees.map((referee) => ({
                    value: referee.id,
                    label: referee.name,
                  })),
                ]}
                onValueChange={(next) => {
                  const referee = competition.referees.find((row) => row.id === next)
                  change({ refereeId: referee?.id ?? null })
                }}
              />
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-text-muted">
            <FormattedMessage id={played ? 'game.locked.played' : 'game.locked.over'} />
          </p>
        )}
        {plan.postponed !== null ? (
          <p role="status" className="flex items-center gap-2 text-sm font-semibold text-warning">
            <CalendarX2 aria-hidden="true" className="size-4" />
            <FormattedMessage id="game.postponed" values={{ reason: plan.postponed }} />
          </p>
        ) : null}
        {clashes.length > 0 ? (
          <ul
            className="flex flex-col gap-1 rounded-xl border border-danger p-3 text-sm"
            data-testid="game-clashes"
          >
            {clashes.map((clash, index) => (
              <li key={index}>
                <ClashText clash={clash} competition={competition} />
              </li>
            ))}
          </ul>
        ) : null}
        {edits.has('schedule') ? (
          <Menu
            align="start"
            trigger={
              <Button variant="secondary" size="sm" data-testid="game-postpone">
                <CalendarX2 aria-hidden="true" className="size-4" />
                <FormattedMessage id="game.postpone" />
              </Button>
            }
          >
            <MenuGroup heading={<FormattedMessage id="game.postpone.why" />}>
              {PostponeReason.options.map((reason) => (
                <MenuItem
                  key={reason}
                  testId={`postpone-${reason}`}
                  onSelect={() => {
                    setDay('')
                    setTime('')
                    change({ scheduledAt: null, postponed: reason })
                  }}
                >
                  <FormattedMessage id={`postpone.${reason}`} />
                </MenuItem>
              ))}
            </MenuGroup>
          </Menu>
        ) : null}
      </section>

      {/* Who plays */}
      {edits.has('pairing') ? (
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="game.pairing" />
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Combobox
              label={intl.formatMessage({ id: 'game.home' })}
              required
              value={match.homeTeamId}
              data-testid="game-home"
              options={teamOptions}
              onValueChange={(next) => {
                const id = competition.teams.find((team) => team.id === next)?.id
                if (id && id !== match.awayTeamId) change({ homeTeamId: id })
              }}
            />
            <Combobox
              label={intl.formatMessage({ id: 'game.away' })}
              required
              value={match.awayTeamId}
              data-testid="game-away"
              options={teamOptions}
              onValueChange={(next) => {
                const id = competition.teams.find((team) => team.id === next)?.id
                if (id && id !== match.homeTeamId) change({ awayTeamId: id })
              }}
            />
            <Stepper
              label={intl.formatMessage({ id: 'game.round' })}
              required
              decreaseLabel={intl.formatMessage({ id: 'game.round.less' })}
              increaseLabel={intl.formatMessage({ id: 'game.round.more' })}
              min={1}
              max={99}
              value={plan.round}
              onValueChange={(round) => {
                change({ round })
              }}
            />
          </div>
        </section>
      ) : null}

      {/* The result */}
      {match.status === 'discarded' || outcome === 'annulled' ? null : (
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="game.result" />
          </h3>
          {/*
           * A game is started, played and given its result on its own page, as
           * a pelada's match on Dia do jogo: every goal with its scorer and
           * minute, the bare score a step away there.
           */}
          {match.status === 'live' || (match.status === 'scheduled' && !played) ? (
            <Link
              to="/app/campeonatos/$competitionId/jogos/$matchId"
              params={{ competitionId: competition.id, matchId: match.id }}
              data-testid="sheet-play"
              className={buttonClass({ fullWidth: true })}
              onClick={onClose}
            >
              <Play aria-hidden="true" className="size-5" />
              <FormattedMessage
                id={match.status === 'live' ? 'game.sheet.openLive' : 'game.sheet.openToPlay'}
              />
            </Link>
          ) : null}
          <Decider championship={championship} match={match} />
          {mayAbandon ? (
            <AbandonPanel match={match} home={homeName} away={awayName} decided={abandoned} />
          ) : null}
          {edits.has('walkover') ? (
            <Menu
              align="start"
              trigger={
                <Button variant="ghost" size="sm" data-testid="game-walkover">
                  <Flag aria-hidden="true" className="size-4" />
                  <FormattedMessage id="game.walkover.record" />
                </Button>
              }
            >
              <MenuGroup heading={<FormattedMessage id="game.walkover.who" />}>
                {(['home', 'away', 'both'] as const).map((absent) => (
                  <MenuItem
                    key={absent}
                    testId={`walkover-${absent}`}
                    onSelect={() => {
                      void recordWalkover({ matchId: match.id, absent })
                    }}
                  >
                    <FormattedMessage
                      id={`game.walkover.${absent}`}
                      values={{ team: absent === 'away' ? awayName : homeName }}
                    />
                  </MenuItem>
                ))}
              </MenuGroup>
            </Menu>
          ) : null}
        </section>
      )}
    </div>
  )
}

/**
 * Taking a game out of the championship, or back in, in words at the foot of
 * the sheet where it is found. A discarded game stays listed as such, with
 * the way back in its place, so it does not ask first. Nothing to do, no footer.
 */
function gameFooter(championship: Championship, match: Match): ReactNode {
  const edits = matchEdits(championship.competition, match, championship.played(match))
  if (!edits.has('discard') && !edits.has('restore')) return undefined
  return (
    <div className="flex sm:justify-end">
      {edits.has('discard') ? (
        <Button
          variant="danger"
          className="w-full sm:w-auto"
          data-testid="game-discard"
          onClick={() => {
            void discardMatch({ matchId: match.id })
          }}
        >
          <Trash2 aria-hidden="true" className="size-4" />
          <FormattedMessage id="game.discard" />
        </Button>
      ) : (
        <Button
          variant="secondary"
          className="w-full sm:w-auto"
          data-testid="game-restore"
          onClick={() => {
            void restoreGame({ matchId: match.id })
          }}
        >
          <RotateCcw aria-hidden="true" className="size-4" />
          <FormattedMessage id="game.restore" />
        </Button>
      )}
    </div>
  )
}
