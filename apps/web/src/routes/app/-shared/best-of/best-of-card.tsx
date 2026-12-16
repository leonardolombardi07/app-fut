import {
  ballotCount,
  bestOfServed,
  displayName,
  oneVoiceShownBallots,
  initials,
  type BestPlace,
  type BestPlayerPoll,
  type Player,
  type PlayerId,
} from '@repo/domain'
import { Info, ListOrdered, Trophy } from 'lucide-react'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { StageCard } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { PlayerLink } from '../player-peek'
import { BallotSheet, Place, type SubmitRanking } from './ballot-sheet'

type View = 'all' | 'organizer' | 'player'
const views: readonly View[] = ['all', 'organizer', 'player']

export type BestOfWords = {
  title: ReactNode
  ballot: string
  cannot: ReactNode
  /** Said in place of the vote while it has not opened; absent, it is open. */
  waiting?: ReactNode
  /** Said while it is open, in place of the pelada's line: until when, for one with a deadline. */
  open?: ReactNode
}

/** Celebration register. What is voted on is the caller's. */
export function BestOfCard({
  words,
  onSubmit,
  poll,
  candidates,
  players,
  viewerId,
  mayVote,
  closed: closedByCaller,
  action,
  testId = 'best-of',
}: {
  words: BestOfWords
  onSubmit: SubmitRanking
  /** None until the first ballot. Its ballots are the viewer's own; `result` is everyone's, as the server counted it. */
  poll:
    (Pick<BestPlayerPoll, 'ballots' | 'result'> & { status?: BestPlayerPoll['status'] }) | undefined
  /** For a vote whose closing is not the poll's own state (a championship's): overrides it. */
  closed?: boolean
  candidates: readonly PlayerId[]
  players: ReadonlyMap<PlayerId, Player>
  viewerId: PlayerId
  mayVote: boolean
  /** Under the vote: what an organizer may do with it (closing it early). */
  action?: ReactNode
  testId?: string
}) {
  const name = useId()
  const [view, setView] = useState<View>('all')
  const [open, setOpen] = useState(false)
  /* A vote not made yet has no ballot to count: its voices change nothing. */
  const result = useMemo(() => bestOfServed(poll ?? { ballots: [] }, 'two'), [poll])
  const mine = useMemo(
    () => poll?.ballots?.find((ballot) => ballot.voterId === viewerId)?.ranking ?? [],
    [poll, viewerId],
  )
  const closed = closedByCaller ?? poll?.status === 'closed'
  /*
   * Views only with two voices (decision 68); below its threshold the server
   * sends the order alone (decision 60): no views, no scores.
   */
  const full = result.detail === 'full' ? result : undefined
  const shown = full === undefined ? 'all' : view
  const standings: readonly (BestPlace & { score?: number })[] =
    full === undefined || shown === 'all' ? result.standings : full.parts[shown].standings
  const others = useMemo(
    () => candidates.filter((playerId) => playerId !== viewerId),
    [candidates, viewerId],
  )

  return (
    <StageCard data-testid={testId} className="p-0">
      <header className="flex items-start gap-3 p-4 pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-stencil text-4xl leading-none uppercase">
            {words.title}
            <Trophy aria-hidden="true" className="size-7 shrink-0 text-volt" />
          </h2>
          <p className="mt-1 text-sm text-on-stage-muted">
            {closed ? (
              <FormattedMessage id="recap.best.closed" />
            ) : words.waiting !== undefined ? (
              words.waiting
            ) : (
              (words.open ?? <FormattedMessage id="recap.best.open" />)
            )}
          </p>
        </div>
      </header>

      {full === undefined ? null : (
        <fieldset className="mx-4 flex rounded-full border border-stage-line bg-stage-raised p-1">
          <legend className="sr-only">
            <FormattedMessage id="recap.best.view" />
          </legend>
          {views.map((option) => (
            <label
              key={option}
              className={cn(
                'flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-full px-2 text-sm font-semibold',
                'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-volt',
                option === view ? 'bg-volt text-on-volt' : 'text-on-stage',
              )}
            >
              <input
                type="radio"
                name={name}
                value={option}
                checked={option === view}
                onChange={() => {
                  setView(option)
                }}
                className="sr-only"
                data-testid={`best-of-view-${option}`}
              />
              <FormattedMessage id={`recap.best.view.${option}`} />
            </label>
          ))}
        </fieldset>
      )}

      {result.detail === 'single' ? (
        <>
          <p className="mx-4 mt-2 text-sm text-on-stage-muted" data-testid="best-of-single">
            <FormattedMessage id="recap.best.single" values={{ count: ballotCount(result) }} />
          </p>
          <Explained summary={<FormattedMessage id="recap.best.howLabel" />}>
            <FormattedMessage id="recap.best.how.single" />
          </Explained>
        </>
      ) : result.detail === 'order' ? (
        standings.length === 0 ? null : (
          <>
            <p className="mx-4 text-sm text-on-stage-muted" data-testid="best-of-order-only">
              {closed ? (
                <FormattedMessage id="recap.best.orderOnly.closed" />
              ) : (
                <FormattedMessage id="recap.best.orderOnly" />
              )}
            </p>
            <Explained summary={<FormattedMessage id="recap.best.hiddenLabel" />}>
              {result.voices === 'one' ? (
                closed ? (
                  <FormattedMessage
                    id="recap.best.hidden.one.closed"
                    values={{ min: oneVoiceShownBallots }}
                  />
                ) : (
                  <FormattedMessage
                    id="recap.best.hidden.one"
                    values={{ min: oneVoiceShownBallots }}
                  />
                )
              ) : closed ? (
                <FormattedMessage id="recap.best.hidden.closed" />
              ) : (
                <FormattedMessage id="recap.best.hidden" />
              )}
            </Explained>
          </>
        )
      ) : full === undefined ? null : (
        <>
          <p className="mx-4 mt-2 text-sm text-on-stage-muted">
            {shown === 'all' ? (
              <FormattedMessage
                id="recap.best.weights"
                values={{
                  organizer: full.parts.organizer.weight,
                  player: full.parts.player.weight,
                  count: ballotCount(full),
                }}
              />
            ) : (
              <FormattedMessage
                id="recap.best.ballots"
                values={{ count: full.parts[shown].ballots }}
              />
            )}
          </p>
          <Explained summary={<FormattedMessage id="recap.best.howLabel" />}>
            <FormattedMessage id="recap.best.how" />
          </Explained>
        </>
      )}

      {standings.length === 0 ? (
        <p className="m-4 rounded-xl border border-dashed border-stage-line p-4 text-center text-on-stage-muted">
          <FormattedMessage id={`recap.best.empty.${shown}`} />
        </p>
      ) : (
        <ol className="mt-3 divide-y divide-stage-line border-y border-stage-line">
          {standings.map((standing) => (
            <Row
              key={standing.playerId}
              place={standing.place}
              score={standing.score}
              player={players.get(standing.playerId)}
            />
          ))}
        </ol>
      )}

      <div className="p-4">
        {words.waiting !== undefined ? null : mayVote && !closed ? (
          <Button
            fullWidth
            className="bg-volt text-on-volt"
            data-testid={`${testId}-rank`}
            onClick={() => {
              setOpen(true)
            }}
          >
            <ListOrdered aria-hidden="true" className="size-5" />
            {mine.length > 0 ? (
              <FormattedMessage id="recap.best.edit" />
            ) : (
              <FormattedMessage id="recap.best.rank" />
            )}
          </Button>
        ) : closed ? null : (
          <p className="text-sm text-on-stage-muted">{words.cannot}</p>
        )}
        {action}
      </div>

      <BallotSheet
        open={open}
        onOpenChange={setOpen}
        title={words.ballot}
        onSubmit={onSubmit}
        candidates={others}
        players={players}
        mine={mine}
      />
    </StageCard>
  )
}

/** A disclosure under the count: how the score is made, or why it is not shown. */
function Explained({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className="mx-4 mt-1 text-sm text-on-stage-muted">
      <summary className="flex min-h-11 cursor-pointer items-center gap-1 font-semibold text-on-stage">
        <Info aria-hidden="true" className="size-4" />
        {summary}
      </summary>
      <p className="pb-2">{children}</p>
    </details>
  )
}

/** A place in the ranking; its score only where the result shows scores. */
function Row({
  place,
  score,
  player,
}: {
  place: number
  score: number | undefined
  player: Player | undefined
}) {
  const intl = useIntl()
  if (!player) return null
  const name = displayName(player)
  const first = place === 1
  return (
    <li
      data-testid={`best-of-row-${player.id}`}
      className={cn(
        'flex min-h-16 items-center gap-3 px-4',
        first && 'bg-linear-to-r from-award-edge via-award-shine to-award-edge text-on-award',
      )}
    >
      <Place place={place} tone="stage" {...(first ? { className: 'text-on-award' } : {})} />
      <Avatar initials={initials(name)} />
      <PlayerLink
        playerId={player.id}
        className="min-w-0 flex-1 truncate text-lg font-semibold underline-offset-4 hover:underline"
      >
        {name}
      </PlayerLink>
      {score === undefined ? null : (
        <span
          className={cn(
            'min-w-12 shrink-0 rounded-lg px-2 py-1 text-center font-teletext text-2xl tabular-nums',
            first ? 'bg-stage text-volt' : 'bg-stage-raised text-volt',
          )}
        >
          <span className="sr-only">
            <FormattedMessage id="recap.best.score" />
          </span>
          {intl.formatNumber(Math.round(score))}
        </span>
      )}
    </li>
  )
}
