import {
  type GroupId,
  type PlayerHistoryDay,
  type RetrospectiveBestDay,
  type RetrospectiveBestGame,
  type RetrospectiveHonours,
  type SessionId,
} from '@repo/domain'
import { CatchBoundary, Link } from '@tanstack/react-router'
import { ArrowRight, Crown, Sparkles, Trophy } from 'lucide-react'
import { Suspense, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { mediaUrl, thumbnailOf, useNewestMediaOf } from '@/lib/data'
import { sideName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'
import { occasionLink } from '../../../../../-shared/stats/occasion'
import { Chapter, Kicker, Lead } from '../chapter'
import { useDayWords } from '../day-words'
import { type Standings } from '../places'
import { useStandingWords } from '../standing-words'

function DayLink({ day }: { day: PlayerHistoryDay }) {
  return (
    <div className="retro-rise retro-rise-late">
      <Link
        {...occasionLink(day.occasion)}
        data-testid="retro-day-link"
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-on-stage-muted px-4 text-sm font-semibold hover:border-volt focus-visible:outline-2 focus-visible:outline-volt"
      >
        <FormattedMessage id={`retrospective.bestDay.open.${day.occasion.kind}`} />
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  )
}

/** What they did, in the celebration's large type; nothing for a zero. */
function Deeds({ goals, assists, won = 0 }: { goals: number; assists: number; won?: number }) {
  if (goals + assists + won === 0) return null
  return (
    <p className="retro-rise flex flex-wrap gap-x-6 gap-y-2 font-stencil text-4xl leading-none uppercase @3xl/retro:text-6xl">
      {goals === 0 ? null : (
        <span>
          <FormattedMessage id="retrospective.bestDay.goals" values={{ count: goals }} />
        </span>
      )}
      {assists === 0 ? null : (
        <span>
          <FormattedMessage id="retrospective.bestDay.assists" values={{ count: assists }} />
        </span>
      )}
      {won === 0 ? null : (
        <span>
          <FormattedMessage id="retrospective.bestDay.wins" values={{ count: won }} />
        </span>
      )}
    </p>
  )
}

export function BestDay({ best, groupId }: { best: RetrospectiveBestDay; groupId: GroupId }) {
  const { day, by } = best
  const words = useDayWords()(day)
  const sessionId = day.session?.id
  return (
    <Chapter id="bestDay">
      <Kicker>
        <FormattedMessage id="retrospective.bestDay.kicker" />
      </Kicker>
      <div className="flex flex-col gap-6 @4xl/retro:flex-row @4xl/retro:items-center @4xl/retro:gap-16">
        <div className="flex min-w-0 flex-1 flex-col gap-4 @4xl/retro:gap-6">
          <p className="retro-word retro-word-beside retro-accent retro-zoom font-stencil break-words uppercase">
            {words.date}
          </p>
          <p className="retro-rise flex flex-col gap-1 text-lg @3xl/retro:text-2xl">
            <span className="font-semibold">{words.title}</span>
            {words.weekday === undefined ? null : (
              <span className="retro-quiet">{words.weekday}</span>
            )}
          </p>
          <Deeds goals={day.totals.goals} assists={day.totals.assists} won={day.totals.won} />
          <Lead>
            <FormattedMessage id={`retrospective.bestDay.lead.${by}`} />
          </Lead>
          <DayLink day={day} />
        </div>
        {sessionId === undefined ? null : (
          /* A bonus: while it loads, with none or with no connection, the chapter stands without it. */
          <CatchBoundary getResetKey={() => sessionId} errorComponent={NoPhoto}>
            <Suspense fallback={null}>
              <DayPhoto groupId={groupId} sessionId={sessionId} />
            </Suspense>
          </CatchBoundary>
        )}
      </div>
    </Chapter>
  )
}

function NoPhoto() {
  return null
}

/** The newest picture of that pelada, when the group kept one. */
function DayPhoto({ groupId, sessionId }: { groupId: GroupId; sessionId: SessionId }) {
  const intl = useIntl()
  const [media] = useNewestMediaOf(groupId, { kind: 'session', sessionId })
  const [failed, setFailed] = useState(false)
  if (media === undefined || failed) return null
  return (
    <img
      onError={() => {
        setFailed(true)
      }}
      src={mediaUrl(thumbnailOf(media.source))}
      width={media.source.width}
      height={media.source.height}
      loading="lazy"
      decoding="async"
      alt={media.title ?? intl.formatMessage({ id: 'retrospective.bestDay.photo' })}
      className="retro-zoom max-h-44 w-auto max-w-full self-start rounded-2xl object-contain shadow-volt @3xl/retro:max-h-56 @4xl/retro:max-h-128 @4xl/retro:max-w-xs @4xl/retro:self-center @6xl/retro:max-w-lg"
    />
  )
}

export function BestGame({ best }: { best: RetrospectiveBestGame }) {
  const intl = useIntl()
  const { day, game, by } = best
  const words = useDayWords()(day)
  const names = { home: sideName(intl, game.teams.home), away: sideName(intl, game.teams.away) }
  return (
    <Chapter id="bestGame" tone="raised">
      <Kicker>
        <FormattedMessage id="retrospective.bestGame.kicker" />
      </Kicker>
      <p className="sr-only">
        <FormattedMessage
          id="retrospective.bestGame.score"
          values={{
            home: names.home,
            homeScore: game.score.home,
            away: names.away,
            awayScore: game.score.away,
          }}
        />
      </p>
      <div
        aria-hidden="true"
        className="retro-zoom grid w-full grid-cols-2 gap-px overflow-hidden rounded-2xl border border-stage-line bg-stage-line"
      >
        {(['home', 'away'] as const).map((side) => (
          <div
            key={side}
            className="scanlines flex min-w-0 flex-col items-center gap-4 bg-stage px-3 py-5 text-center @3xl/retro:py-8"
          >
            <span className="flex w-full min-w-0 items-center justify-center gap-2 font-stencil text-2xl leading-none uppercase @3xl/retro:gap-4 @3xl/retro:text-5xl">
              <TeamMark team={game.teams[side]} name={names[side]} size="sm" zoomable={false} />
              <span className="min-w-0 break-words">{names[side]}</span>
            </span>
            <span
              className={cn(
                'retro-score font-teletext tabular-nums',
                game.side === side && 'text-volt',
              )}
            >
              {game.score[side]}
            </span>
            {/* Both keep the line, so the two scores stay level. */}
            <span
              className={cn(
                'font-teletext text-xl leading-none tracking-wider text-volt uppercase',
                game.side !== side && 'invisible',
              )}
            >
              <FormattedMessage id="retrospective.bestGame.side" />
            </span>
          </div>
        ))}
      </div>
      <Deeds goals={game.goals} assists={game.assists} />
      <Lead>
        <FormattedMessage
          id={`retrospective.bestGame.lead.${by}`}
          values={{ day: words.title, date: words.date }}
        />
      </Lead>
      <DayLink day={day} />
    </Chapter>
  )
}

export function Honours({
  honours,
  standings,
}: {
  honours: RetrospectiveHonours
  standings: Standings
}) {
  const intl = useIntl()
  const words = useStandingWords()
  const { crowns, bestGoals, titles } = honours
  function times(count: number): string {
    return intl.formatMessage({ id: 'retrospective.honours.times' }, { count })
  }
  /* A title is the team's, and one of a kind: it takes no place. */
  const rows: {
    id: string
    icon: ReactNode
    text: string
    count?: string
    place?: string | undefined
  }[] = titles.map((title) => ({
    id: title.competitionId,
    icon: <Trophy />,
    text: intl.formatMessage({ id: 'retrospective.honours.titleWon' }, { name: title.name }),
  }))
  if (crowns > 0) {
    rows.push({
      id: 'crowns',
      icon: <Crown />,
      text: intl.formatMessage({ id: 'retrospective.honours.crowns' }),
      count: times(crowns),
      place: words.long('crowns', standings('crowns')),
    })
  }
  if (bestGoals > 0) {
    rows.push({
      id: 'bestGoals',
      icon: <Sparkles />,
      text: intl.formatMessage({ id: 'retrospective.honours.bestGoals' }),
      count: times(bestGoals),
      place: words.long('bestGoals', standings('bestGoals')),
    })
  }
  return (
    <Chapter id="honours">
      <Kicker>
        <FormattedMessage id="retrospective.honours.kicker" />
      </Kicker>
      <ul className="flex flex-col">
        {rows.map((row) => (
          <li
            key={row.id}
            className="retro-rise flex items-center gap-5 border-b border-stage-line py-5 last:border-b-0 @3xl/retro:gap-8 @3xl/retro:py-8"
          >
            <span
              aria-hidden="true"
              className="flex shrink-0 text-volt *:size-12 @3xl/retro:*:size-20"
            >
              {row.icon}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="font-stencil text-2xl leading-none break-words uppercase @3xl/retro:text-5xl">
                {row.text}
              </span>
              {row.place === undefined ? null : (
                <span className="retro-accent font-teletext text-lg leading-tight tracking-wider uppercase @3xl/retro:text-2xl">
                  {row.place}
                </span>
              )}
            </span>
            {row.count === undefined ? null : (
              <span className="shrink-0 font-stencil text-6xl leading-none text-volt tabular-nums @3xl/retro:text-8xl">
                {row.count}
              </span>
            )}
          </li>
        ))}
      </ul>
    </Chapter>
  )
}
