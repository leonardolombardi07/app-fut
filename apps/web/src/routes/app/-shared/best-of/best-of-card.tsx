import {
  bestOf,
  displayName,
  initials,
  type BestPlayerPoll,
  type BestStanding,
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

/** What a best-of card says about itself: a pelada's, or one award of a championship. */
export type BestOfWords = {
  /** The card's heading: "Melhores da pelada", "Craque do campeonato". */
  title: ReactNode
  /** The ballot sheet's title. */
  ballot: string
  /** Said to someone who may not vote. */
  cannot: ReactNode
  /** Said in place of the vote while it has not opened; absent, it is open. */
  waiting?: ReactNode
  /** Said while it is open, in place of the pelada's line: until when, for one with a deadline. */
  open?: ReactNode
}

/**
 * "Melhores da pelada", and each award of a championship: the combined
 * ranking, and the organizers' and the players' own, each with its share.
 * Celebration register: a ranking. What is voted on is the caller's: it gives
 * the ballots, who can be named, the words and how a ranking is sent.
 */
export function BestOfCard({
  words,
  onSubmit,
  poll,
  candidates,
  players,
  viewerId,
  mayVote,
  closed: closedByCaller,
  testId = 'best-of',
}: {
  words: BestOfWords
  onSubmit: SubmitRanking
  /** The poll's ballots and state; none until the first ballot. */
  poll: (Pick<BestPlayerPoll, 'ballots'> & { status?: BestPlayerPoll['status'] }) | undefined
  /** For a vote whose closing is not the poll's own state (a championship's): overrides it. */
  closed?: boolean
  candidates: readonly PlayerId[]
  players: ReadonlyMap<PlayerId, Player>
  viewerId: PlayerId
  mayVote: boolean
  testId?: string
}) {
  const name = useId()
  const [view, setView] = useState<View>('all')
  const [open, setOpen] = useState(false)
  const ballots = useMemo(() => poll?.ballots ?? [], [poll])
  const result = useMemo(() => bestOf(ballots), [ballots])
  const mine = useMemo(
    () => ballots.find((ballot) => ballot.voterId === viewerId)?.ranking ?? [],
    [ballots, viewerId],
  )
  const closed = closedByCaller ?? poll?.status === 'closed'
  const standings =
    view === 'all'
      ? result.standings
      : view === 'organizer'
        ? result.parts.organizer.standings
        : result.parts.player.standings
  const votes =
    view === 'all'
      ? ballots.length
      : view === 'organizer'
        ? result.parts.organizer.ballots
        : result.parts.player.ballots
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

      <p className="mx-4 mt-2 text-sm text-on-stage-muted">
        {view === 'all' ? (
          <FormattedMessage
            id="recap.best.weights"
            values={{
              organizer: result.parts.organizer.weight,
              player: result.parts.player.weight,
              count: ballots.length,
            }}
          />
        ) : (
          <FormattedMessage id="recap.best.ballots" values={{ count: votes }} />
        )}
      </p>

      <details className="mx-4 mt-1 text-sm text-on-stage-muted">
        <summary className="flex min-h-11 cursor-pointer items-center gap-1 font-semibold text-on-stage">
          <Info aria-hidden="true" className="size-4" />
          <FormattedMessage id="recap.best.howLabel" />
        </summary>
        <p className="pb-2">
          <FormattedMessage id="recap.best.how" />
        </p>
      </details>

      {standings.length === 0 ? (
        <p className="m-4 rounded-xl border border-dashed border-stage-line p-4 text-center text-on-stage-muted">
          <FormattedMessage id={`recap.best.empty.${view}`} />
        </p>
      ) : (
        <ol className="mt-3 divide-y divide-stage-line border-y border-stage-line">
          {standings.map((standing) => (
            <Row
              key={standing.playerId}
              standing={standing}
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

function Row({ standing, player }: { standing: BestStanding; player: Player | undefined }) {
  const intl = useIntl()
  if (!player) return null
  const name = displayName(player)
  const first = standing.place === 1
  return (
    <li
      data-testid={`best-of-row-${standing.playerId}`}
      className={cn(
        'flex min-h-16 items-center gap-3 px-4',
        first && 'bg-linear-to-r from-award-edge via-award-shine to-award-edge text-on-award',
      )}
    >
      <Place
        place={standing.place}
        tone="stage"
        {...(first ? { className: 'text-on-award' } : {})}
      />
      <Avatar initials={initials(name)} />
      <PlayerLink
        playerId={player.id}
        className="min-w-0 flex-1 truncate text-lg font-semibold underline-offset-4 hover:underline"
      >
        {name}
      </PlayerLink>
      <span
        className={cn(
          'min-w-12 shrink-0 rounded-lg px-2 py-1 text-center font-teletext text-2xl tabular-nums',
          first ? 'bg-stage text-volt' : 'bg-stage-raised text-volt',
        )}
      >
        <span className="sr-only">
          <FormattedMessage id="recap.best.score" />
        </span>
        {intl.formatNumber(Math.round(standing.score))}
      </span>
    </li>
  )
}
