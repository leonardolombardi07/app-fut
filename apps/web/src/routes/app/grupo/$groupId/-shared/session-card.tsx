import { displayName, type Player, type Session, type SkillScore } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CalendarDays, Goal, MapPin, Trophy, Users } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { SoccerBall } from '@/components/icons/soccer-ball'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, space, unknownValue } from '@/lib/punctuation'
import { ScoreChip } from '../../../-shared/skill/score-chip'
import { type SessionFacts } from './use-session-facts'
import { PlayerAvatar } from '../../../-shared/player-avatar'
import { PlayerLink } from '../../../-shared/player-peek'
import { daySubject, intentProps } from '@/lib/data'

/** Above the title's stretched link, so it is its own target. */
const factLinkClass =
  'relative z-10 inline-flex min-h-11 max-w-full min-w-0 items-center rounded underline decoration-border underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-action md:min-h-0'

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-2">
      <span aria-hidden="true" className="flex size-4 shrink-0 text-text-muted *:size-4">
        {icon}
      </span>
      <span className="flex min-w-0 items-center truncate">{children}</span>
    </li>
  )
}

/** In the same box as a team's on the board, and the way to those teams: the level is theirs. */
function Level({ value, session }: { value: number | null; session: Session }) {
  const intl = useIntl()
  const format = useFormat()
  return (
    <Link
      to="/app/pelada/$sessionId/times"
      params={{ sessionId: session.id }}
      data-testid={`session-${session.id}-teams`}
      className={cn(
        'relative z-10 flex min-h-11 min-w-14 shrink-0 flex-col items-center justify-center rounded-lg border px-2 py-1 leading-none transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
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
      <span className="sr-only">
        {space}
        {intl.formatMessage({ id: 'sessions.level.teams' })}
      </span>
    </Link>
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
  return null
}

/**
 * Each fact leads where it is told in full, so the card needs no row of area
 * chips. The whole card opens the day: the title's link stretches over it, and
 * the facts and the winner sit above that layer as links of their own.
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
          {/* The level sits beside the facts instead of squeezing the title. */}
          <div className="flex items-start gap-3">
            <SoccerBall aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-text-muted" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <h3 className="text-lg leading-tight font-semibold">
                <Link
                  to="/app/pelada/$sessionId"
                  params={{ sessionId: session.id }}
                  {...intentProps(daySubject(session.id))}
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
            <nav
              /* Named after its day: a list of cards has many of these, and landmarks must differ. */
              aria-label={intl.formatMessage(
                { id: 'sessions.areas' },
                { date: format.shortDay(session.startsAt), time: format.time(session.startsAt) },
              )}
              className="min-w-0 flex-1"
            >
              <ul className="flex flex-col text-sm md:gap-1">
                {/* The day itself: the title already leads there. */}
                <Fact icon={<CalendarDays />}>
                  <span className="flex min-h-11 items-center truncate md:min-h-0">
                    {named ? (
                      <>
                        <span className="first-letter:uppercase">
                          {format.shortDay(session.startsAt)}
                        </span>
                        <span className="whitespace-pre">{dot}</span>
                      </>
                    ) : null}
                    {format.time(session.startsAt)}
                    {session.durationMinutes === undefined ? null : (
                      <>
                        <span className="whitespace-pre">{dot}</span>
                        {format.duration(session.durationMinutes)}
                      </>
                    )}
                  </span>
                </Fact>
                {venueName === undefined ? null : (
                  <Fact icon={<MapPin />}>
                    <Link
                      to="/app/campo/$venueId"
                      params={{ venueId: session.venueId }}
                      data-testid={`session-${session.id}-venue`}
                      className={factLinkClass}
                    >
                      <span className="truncate">{venueName}</span>
                    </Link>
                  </Fact>
                )}
                <Fact icon={<Users />}>
                  <Link
                    to="/app/pelada/$sessionId/jogadores"
                    params={{ sessionId: session.id }}
                    data-testid={`session-${session.id}-players`}
                    className={factLinkClass}
                  >
                    <span className="truncate">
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
                      ) : facts.booked > 0 ? (
                        <FormattedMessage
                          id="sessions.confirmed.booked"
                          values={{
                            count: facts.confirmed - facts.booked,
                            capacity: session.capacity,
                            booked: facts.booked,
                          }}
                        />
                      ) : (
                        <FormattedMessage
                          id="sessions.confirmed"
                          values={{ count: facts.confirmed, capacity: session.capacity }}
                        />
                      )}
                    </span>
                  </Link>
                </Fact>
                {played && (facts.day.goals > 0 || facts.day.matches > 0) ? (
                  <Fact icon={<Goal />}>
                    <Link
                      to="/app/pelada/$sessionId/jogadores"
                      search={{ aba: 'geral' }}
                      params={{ sessionId: session.id }}
                      data-testid={`session-${session.id}-goals`}
                      className={factLinkClass}
                    >
                      <span className="truncate">
                        <FormattedMessage id="common.goals" values={{ count: facts.day.goals }} />
                      </span>
                    </Link>
                    {facts.day.matches > 0 ? (
                      <>
                        <span aria-hidden="true" className="whitespace-pre">
                          {dot}
                        </span>
                        <Link
                          to="/app/pelada/$sessionId/partidas"
                          params={{ sessionId: session.id }}
                          data-testid={`session-${session.id}-matches`}
                          className={factLinkClass}
                        >
                          <span className="truncate">
                            <FormattedMessage
                              id="sessions.matches"
                              values={{ count: facts.day.matches }}
                            />
                          </span>
                        </Link>
                      </>
                    ) : null}
                  </Fact>
                ) : null}
              </ul>
            </nav>
            {cancelled ? null : <Level value={facts.level} session={session} />}
          </div>
        </div>

        {mvp ? (
          /*
           * The day's crowning: celebration register, so gold and never near
           * money. The strip leads to the resenha; the name above it opens the player.
           */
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
