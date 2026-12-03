import { displayName, type Player, type Session, type SkillScore } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { CalendarDays, Goal, MapPin, Trophy, Users } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { SoccerBall } from '@/components/icons/soccer-ball'
import { Badge } from '@/components/ui/badge'
import { chipClass } from '@/components/ui/chip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, space, unknownValue } from '@/lib/punctuation'
import { ScoreChip } from '../../../../-shared/skill/score-chip'
import { type SessionFacts } from './use-session-facts'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { PlayerLink } from '../../../../-shared/player-peek'

/* The overview is the card itself: its title leads there. */
const areas = [
  { label: 'hub.matches', to: '/app/pelada/$sessionId/partidas', testId: 'matches' },
  { label: 'hub.teams', to: '/app/pelada/$sessionId/times', testId: 'teams' },
  { label: 'hub.players', to: '/app/pelada/$sessionId/jogadores', testId: 'players' },
] as const satisfies readonly { label: MessageKey; to: string; testId: string }[]

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-2">
      <span aria-hidden="true" className="flex size-4 shrink-0 text-text-muted *:size-4">
        {icon}
      </span>
      <span className="min-w-0 truncate">{children}</span>
    </li>
  )
}

/** The day's average level, in the same box as a team's on the board. */
function Level({ value }: { value: number | null }) {
  const intl = useIntl()
  const format = useFormat()
  return (
    <span
      className={cn(
        'flex min-w-14 shrink-0 flex-col items-center rounded-lg border px-2 py-1 leading-none',
        value === null
          ? 'border-dashed border-border bg-surface'
          : 'border-transparent bg-linear-to-br from-rating-from to-rating-to text-on-rating',
      )}
    >
      <span className="text-xs font-semibold tracking-wide uppercase" aria-hidden="true">
        <FormattedMessage id="sessions.level.short" />
      </span>
      <span className="sr-only">
        {intl.formatMessage({ id: 'sessions.level' })}
        {space}
      </span>
      <span className="text-xl font-bold tabular-nums">
        {value === null ? unknownValue : format.average(value)}
      </span>
    </span>
  )
}

function Status({ session }: { session: Session }) {
  if (session.status === 'live') {
    return (
      <Badge tone="positive">
        <FormattedMessage id="session.status.live" />
      </Badge>
    )
  }
  if (session.status === 'cancelled') {
    return (
      <Badge>
        <FormattedMessage id="session.status.cancelled" />
      </Badge>
    )
  }
  /* A finished day says nothing more: how much of it was logged is not shown for now. */
  return null
}

/**
 * One day in the list: its name or date, the facts that tell days apart, its
 * average level, a way into each area, and who the group crowned.
 *
 * The whole card opens the day: the title's link stretches over it, and the
 * area chips and the winner sit above that layer as links of their own.
 */
export function SessionCard({
  session,
  facts,
  venueName,
  mvp,
  menu,
}: {
  session: Session
  facts: SessionFacts
  venueName: string | undefined
  mvp: { player: Player; score: SkillScore | null } | undefined
  /** The "more" menu beside the title, for whoever manages the pelada. */
  menu?: ReactNode
}) {
  const intl = useIntl()
  const format = useFormat()
  const named = session.name !== undefined
  const played = session.status === 'finished' || session.status === 'live'
  const cancelled = session.status === 'cancelled'

  return (
    <li className="min-w-0">
      <article
        className={cn(
          'relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface transition-colors focus-within:border-action hover:border-text-muted',
          cancelled && 'opacity-70',
        )}
      >
        <div className="flex flex-1 flex-col gap-3 p-4">
          {/*
           * The title has the whole width: a date never breaks in two, and a
           * name gets two lines before it is cut. The level sits beside the
           * facts, which are short, instead of squeezing the title.
           */}
          <div className="flex items-start gap-3">
            <SoccerBall aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-text-muted" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <h3 className="text-lg leading-tight font-semibold">
                <Link
                  to="/app/pelada/$sessionId"
                  params={{ sessionId: session.id }}
                  data-testid={`session-${session.id}`}
                  className={cn(
                    'outline-none after:absolute after:inset-0 after:rounded-2xl',
                    named ? 'line-clamp-2' : 'block truncate',
                  )}
                >
                  {session.name ?? (
                    <FormattedMessage
                      id="sessions.day"
                      values={{
                        weekday: (
                          <span className="capitalize">{format.weekday(session.startsAt)}</span>
                        ),
                        date: format.date(session.startsAt),
                      }}
                    />
                  )}
                </Link>
              </h3>
              <div className="flex flex-wrap gap-1.5 empty:hidden">
                <Status session={session} />
              </div>
            </div>
            {/* Above the title's stretched link, so it opens the menu and not the day. */}
            {menu === undefined ? null : (
              <div className="relative -mt-2 -mr-2 shrink-0">{menu}</div>
            )}
          </div>

          <div className="flex items-start gap-3">
            <ul className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
              <Fact icon={<CalendarDays />}>
                {named ? (
                  <>
                    <span className="first-letter:uppercase">
                      {format.shortDay(session.startsAt)}
                    </span>
                    {dot}
                  </>
                ) : null}
                {format.time(session.startsAt)}
              </Fact>
              {venueName === undefined ? null : <Fact icon={<MapPin />}>{venueName}</Fact>}
              <Fact icon={<Users />}>
                {played || cancelled ? (
                  <FormattedMessage
                    id="sessions.players"
                    values={{ count: facts.players.length }}
                  />
                ) : session.capacity === undefined ? (
                  <FormattedMessage
                    id="sessions.confirmed.open"
                    values={{ count: facts.confirmed }}
                  />
                ) : (
                  <FormattedMessage
                    id="sessions.confirmed"
                    values={{ count: facts.confirmed, capacity: session.capacity }}
                  />
                )}
              </Fact>
              {played && (facts.day.goals > 0 || facts.day.matches > 0) ? (
                <Fact icon={<Goal />}>
                  <FormattedMessage id="common.goals" values={{ count: facts.day.goals }} />
                  {facts.day.matches > 0 ? (
                    <>
                      {dot}
                      <FormattedMessage
                        id="sessions.matches"
                        values={{ count: facts.day.matches }}
                      />
                    </>
                  ) : null}
                </Fact>
              ) : null}
            </ul>
            {cancelled ? null : <Level value={facts.level} />}
          </div>

          {cancelled ? null : (
            <nav
              /* Named after its day: a list of cards has many of these, and landmarks must differ. */
              aria-label={intl.formatMessage(
                { id: 'sessions.areas' },
                { date: format.shortDay(session.startsAt), time: format.time(session.startsAt) },
              )}
              className="relative z-10 mt-auto flex flex-wrap gap-1.5"
            >
              {areas.map((area) => (
                <Link
                  key={area.testId}
                  to={area.to}
                  params={{ sessionId: session.id }}
                  data-testid={`session-${session.id}-${area.testId}`}
                  className={cn(chipClass(false), 'px-3')}
                >
                  <FormattedMessage id={area.label} />
                </Link>
              ))}
            </nav>
          )}
        </div>

        {mvp ? (
          /* The day's crowning: celebration register, so gold and never near money. */
          /* The strip leads to the resenha; the name above it opens the player. */
          <div className="relative z-10 flex min-h-14 items-center gap-3 bg-linear-to-r from-award-edge via-award-shine to-award-edge px-4 py-2 text-on-award">
            <Link
              to="/app/pelada/$sessionId/resenha"
              params={{ sessionId: session.id }}
              data-testid={`session-${session.id}-mvp`}
              className="absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-text"
            >
              <span className="sr-only">
                {intl.formatMessage({ id: 'recap.best.title' })}
                {space}
                {displayName(mvp.player)}
              </span>
            </Link>
            <Trophy aria-hidden="true" className="pointer-events-none relative size-5 shrink-0" />
            <span className="pointer-events-none relative">
              <PlayerAvatar player={mvp.player} size="sm" zoomable={false} />
            </span>
            <span className="pointer-events-none relative min-w-0 flex-1 truncate font-semibold">
              <PlayerLink
                playerId={mvp.player.id}
                className="pointer-events-auto underline-offset-4 hover:underline"
              >
                {displayName(mvp.player)}
              </PlayerLink>
            </span>
            <span className="pointer-events-none relative">
              <ScoreChip value={mvp.score} size="sm" />
            </span>
          </div>
        ) : null}
      </article>
    </li>
  )
}
