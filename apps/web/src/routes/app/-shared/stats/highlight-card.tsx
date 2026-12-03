import { displayName, type Occasion, type Player, type PlayerId } from '@repo/domain'
import { CalendarDays, ListOrdered } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { StageCard } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { PlayerAvatar } from '../player-avatar'
import { PlayerLink } from '../player-peek'
import { ResultRecord, type ResultCounts } from '../result-disc'
import { occasionLink } from './occasion'
import { CardPointsHelp, type PointsNote } from './points'
import { PosterShare, posterFace } from './poster-share'

/** Who or what a card is about: a player, with their photo and a way to them, or a team, a day. */
export type CardSubject = { kind: 'player'; player: Player } | { kind: 'text'; text: string }

/** A player by id, as a card names them: their name alone when they are no longer known. */
export function playerSubject(
  players: ReadonlyMap<PlayerId, Player>,
  playerId: PlayerId,
  fallback = '',
): CardSubject {
  const player = players.get(playerId)
  return player === undefined ? { kind: 'text', text: fallback } : { kind: 'player', player }
}

export function textSubject(text: string): CardSubject {
  return { kind: 'text', text }
}

export function subjectName(subject: CardSubject): string {
  return subject.kind === 'player' ? displayName(subject.player) : subject.text
}

/** What one card says: who, how much, and the line that explains it. */
export type CardFact = {
  id: string
  title: string
  /** The title away from the screen, where "seu" would be nobody's: defaults to `title`. */
  shareTitle?: string
  subjects: readonly CardSubject[]
  value: string
  /** True of everyone the card names, or empty. */
  detail: string
  /** Wins, draws and losses, said after `detail` as discs. */
  record?: ResultCounts
  /** Others with exactly the same numbers. */
  tied: number
  /** The day it happened on, when it is one game or one night: the card leads there. */
  occasion?: Occasion
  /** When its number is points: a "?" beside it says how they are counted. Not shared. */
  points?: PointsNote
}

/** Where a card is from, for what leaves the app. */
export type CardOrigin = { groupName: string; periodLabel: string; url: string }

/** One card worth posting: the title in teletext, the names in stencil, the number in volt. */
export function HighlightCard({
  fact,
  index,
  origin,
  onOpenRanking,
}: {
  fact: CardFact
  /** Its place in the grid: neighbours tilt opposite ways. */
  index: number
  origin: CardOrigin
  /** When the card is the top of a ranking with more to show. */
  onOpenRanking?: () => void
}) {
  const intl = useIntl()
  const names = intl.formatList(fact.subjects.map(subjectName), { type: 'conjunction' })
  const people = fact.subjects.flatMap((subject) =>
    subject.kind === 'player' ? [subject.player] : [],
  )
  const title = fact.shareTitle ?? fact.title
  const tied =
    fact.tied > 0 ? intl.formatMessage({ id: 'stats.highlight.tied' }, { count: fact.tied }) : ''
  /* What leaves the app is text: the record goes as letters there. */
  const detail = [
    fact.detail,
    fact.record === undefined
      ? ''
      : intl.formatMessage({ id: 'stats.highlight.record' }, { ...fact.record }),
    tied,
  ]
    .filter((part) => part !== '')
    .join(dot)
  const shareText = intl.formatMessage(
    { id: 'stats.highlight.shareText' },
    {
      title,
      names,
      value: fact.value,
      detail,
      group: origin.groupName,
      period: origin.periodLabel,
    },
  )
  return (
    <li className="flex">
      <StageCard
        /* A slight, alternating tilt where there is room; straight on a phone. */
        className={cn(
          'relative flex w-full flex-col gap-3',
          index % 2 === 0 ? '@xl:-rotate-1' : '@xl:rotate-1',
        )}
        data-testid={`highlight-${fact.id}`}
      >
        <p className="font-teletext text-lg leading-none tracking-widest text-volt uppercase">
          {fact.title}
        </p>
        {people.length === 0 ? null : (
          /* Faces first: the group knows them before it reads them. Each opens its player. */
          <ul
            className="relative z-10 flex flex-wrap gap-2"
            data-testid={`highlight-${fact.id}-faces`}
          >
            {people.map((player) => (
              <li key={player.id}>
                <PlayerLink
                  playerId={player.id}
                  tab="estatisticas"
                  redundant
                  className="block rounded-full hover:opacity-80"
                >
                  <PlayerAvatar
                    player={player}
                    size={people.length > 2 ? 'base' : 'lg'}
                    zoomable={false}
                    className="border-stage-line"
                  />
                </PlayerLink>
              </li>
            ))}
          </ul>
        )}
        {/* Three names or more need the width: the number goes under them. */}
        <div
          className={cn(
            'flex gap-3',
            fact.subjects.length >= 3 ? 'flex-col items-start' : 'items-end justify-between',
          )}
        >
          <h3 className="min-w-0 font-stencil text-3xl leading-none break-words uppercase">
            {intl.formatList(
              fact.subjects.map((subject, index) =>
                subject.kind === 'player' ? (
                  <PlayerLink
                    key={subject.player.id}
                    playerId={subject.player.id}
                    tab="estatisticas"
                    testId={`highlight-${fact.id}-player`}
                    className="relative z-10 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-volt"
                  >
                    {displayName(subject.player)}
                  </PlayerLink>
                ) : (
                  /* Keyed by place: two teams may share a name. */
                  <span key={`text-${String(index)}`}>{subject.text}</span>
                ),
              ),
              { type: 'conjunction' },
            )}
          </h3>
          <p className="shrink-0 font-stencil text-5xl leading-none text-volt tabular-nums">
            {fact.value}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-on-stage-muted empty:hidden">
          {fact.detail === '' ? null : <span>{fact.detail}</span>}
          {fact.record === undefined ? null : <ResultRecord record={fact.record} />}
          {tied === '' ? null : <span>{tied}</span>}
          {fact.points === undefined ? null : (
            /* Over the card's ranking button, which covers the rest of it. */
            <span className="relative z-10 -ml-2">
              <CardPointsHelp
                note={fact.points}
                record={fact.record}
                testId={`highlight-${fact.id}-points`}
              />
            </span>
          )}
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-stage-line pt-3">
          {onOpenRanking ? (
            /* Covers the card: a tap anywhere but on a player or a share opens the ranking. */
            <button
              type="button"
              data-testid={`highlight-${fact.id}-ranking`}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-stage-line px-4 text-sm font-semibold text-on-stage after:absolute after:inset-0 after:rounded-2xl hover:border-volt focus-visible:outline-2 focus-visible:outline-volt"
              onClick={onOpenRanking}
            >
              <ListOrdered aria-hidden="true" className="size-4" />
              <FormattedMessage id="stats.highlight.ranking" />
            </button>
          ) : fact.occasion === undefined ? (
            <span className="truncate font-teletext text-base tracking-wider text-on-stage-muted uppercase">
              {origin.periodLabel}
            </span>
          ) : (
            <Link
              {...occasionLink(fact.occasion)}
              data-testid={`highlight-${fact.id}-day`}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-stage-line px-4 text-sm font-semibold text-on-stage hover:border-volt"
            >
              <CalendarDays aria-hidden="true" className="size-4" />
              <FormattedMessage id="stats.historic.open" />
            </Link>
          )}
          <span className="relative z-10">
            <PosterShare
              testId={`highlight-${fact.id}-share`}
              fileName={fact.id}
              text={shareText}
              url={origin.url}
              poster={() => ({
                kind: 'award',
                group: origin.groupName,
                period: origin.periodLabel,
                app: intl.formatMessage({ id: 'app.name' }),
                title,
                names,
                value: fact.value,
                detail,
                faces: people.map(posterFace),
              })}
            />
          </span>
        </div>
      </StageCard>
    </li>
  )
}
