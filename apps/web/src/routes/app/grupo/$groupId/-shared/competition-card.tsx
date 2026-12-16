import { competitionTimeZone, isTableStage, presetIds, type Competition } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import {
  CalendarDays,
  ChevronRight,
  Clock,
  Layers,
  ListChecks,
  MapPin,
  Trophy,
  Users,
} from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/cn'
import { FormatPreview } from '@/lib/competition/format-preview'
import { useFormat } from '@/lib/format'
import { ClockProvider } from '@/lib/intl'
import { dot, space } from '@/lib/punctuation'
import { type CompetitionFacts } from './use-competition-facts'
import { competitionTeamName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'
import { useZoneNote } from '../../../-shared/item-clock'
import { CourtFormat } from '../../../-shared/places/format-icon'
import { cupSubject, intentProps } from '@/lib/data'

/** Above the title's stretched link, so it is its own target. */
const factLinkClass =
  'relative z-10 inline-flex min-h-11 max-w-full min-w-0 items-center rounded underline decoration-border underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-action md:min-h-0'

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-2">
      <span aria-hidden="true" className="flex size-4 shrink-0 text-text-muted *:size-4">
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 items-center">{children}</span>
    </li>
  )
}

function Status({ facts }: { facts: CompetitionFacts }) {
  if (facts.live) {
    return (
      <Badge tone="positive">
        <FormattedMessage id="session.status.live" />
      </Badge>
    )
  }
  if (facts.phase === 'running') {
    return (
      <Badge tone="positive">
        <FormattedMessage id="competitions.status.running" />
      </Badge>
    )
  }
  return (
    <Badge>
      <FormattedMessage
        id={facts.phase === 'finished' ? 'competitions.status.finished' : 'competitions.upcoming'}
      />
    </Badge>
  )
}

function Progress({ facts }: { facts: CompetitionFacts }) {
  const share = facts.games === 0 ? 0 : facts.played / facts.games
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <span className="truncate">
        {facts.games === 0 ? (
          <FormattedMessage id="competitions.games.none" />
        ) : (
          <FormattedMessage
            id="competitions.games"
            values={{ played: facts.played, total: facts.games }}
          />
        )}
      </span>
      {facts.games === 0 ? null : (
        <span
          aria-hidden="true"
          className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-border"
        >
          {/* A track of ten steps: arbitrary widths are not allowed, and a tenth is enough to read. */}
          <span
            className={cn('block h-full rounded-full bg-action', steps[Math.round(share * 10)])}
          />
        </span>
      )}
    </span>
  )
}

const steps = [
  'w-0',
  'w-1/10',
  'w-2/10',
  'w-3/10',
  'w-4/10',
  'w-5/10',
  'w-6/10',
  'w-7/10',
  'w-8/10',
  'w-9/10',
  'w-full',
] as const

/**
 * Each fact leads where it is told in full, so the card needs no row of area
 * chips. The whole card opens the championship: the title's link stretches
 * over it, and the facts sit above that layer as links of their own.
 */
type CardProps = {
  competition: Competition
  facts: CompetitionFacts
  venueName: string | undefined
  /** The league it is a division of, if any. */
  seriesName: string | undefined
  /** The "more" menu beside the name, for the group's organizers. */
  menu?: ReactNode
}

/**
 * On the championship's own clock, as its pages and rules are, not the
 * group's page's: a game at 20h in Manaus reads 20h here too, named when the
 * device would read it otherwise.
 */
export function CompetitionCard(props: CardProps) {
  return (
    <ClockProvider timeZone={competitionTimeZone(props.competition)}>
      <CardOnClock {...props} />
    </ClockProvider>
  )
}

function CardOnClock({ competition, facts, venueName, seriesName, menu }: CardProps) {
  const intl = useIntl()
  const format = useFormat()
  const note = useZoneNote()
  const preset = presetIds.find((id) => id === competition.preset)
  const table = competition.stages.some(isTableStage)
  const params = { competitionId: competition.id }

  return (
    <li className="min-w-0">
      <article className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface transition-colors focus-within:border-action hover:border-text-muted">
        <div className="flex flex-1 flex-col gap-3 p-4">
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <h3 className="font-display text-3xl leading-none uppercase">
                <Link
                  to="/app/campeonatos/$competitionId"
                  params={params}
                  {...intentProps(cupSubject(competition.id))}
                  data-testid={`competition-${competition.id}`}
                  className="line-clamp-2 outline-none after:absolute after:inset-0 after:rounded-2xl"
                >
                  {competition.name}
                </Link>
              </h3>
              {/* The status sits on this line, not beside the name, so a long name keeps the width. */}
              <span className="flex min-w-0 items-center gap-2 text-sm text-text-muted">
                <Link
                  to={
                    table
                      ? '/app/campeonatos/$competitionId/tabela'
                      : '/app/campeonatos/$competitionId/chave'
                  }
                  params={params}
                  data-testid={`competition-${competition.id}-${table ? 'table' : 'bracket'}`}
                  className={cn(factLinkClass, 'gap-2')}
                >
                  <FormatPreview stages={competition.stages} teams={competition.teams.length} />
                  <span className="min-w-0">
                    {preset ? (
                      <FormattedMessage id={`preset.${preset}.name`} />
                    ) : (
                      <FormattedMessage
                        id={table ? 'championship.area.table' : 'championship.area.bracket'}
                      />
                    )}
                  </span>
                </Link>
                <span className="ml-auto shrink-0">
                  <Status facts={facts} />
                </span>
              </span>
            </div>
            {/* Above the name's stretched link, so it opens the menu and not the championship. */}
            {menu === undefined ? (
              <ChevronRight aria-hidden="true" className="mt-1 size-5 shrink-0 text-text-muted" />
            ) : (
              <div className="relative -mt-2 -mr-2 shrink-0">{menu}</div>
            )}
          </div>

          <nav
            /* Named after its championship: a list of cards has many of these. */
            aria-label={intl.formatMessage(
              { id: 'competitions.areas' },
              { name: competition.name },
            )}
          >
            <ul className="flex flex-col text-sm md:gap-1">
              <Fact icon={<CalendarDays />}>
                <Link
                  to="/app/campeonatos/$competitionId/agenda"
                  params={params}
                  data-testid={`competition-${competition.id}-schedule`}
                  className={factLinkClass}
                >
                  <span className="truncate">
                    {facts.span === undefined ? (
                      <FormattedMessage id="competitions.dates.none" />
                    ) : format.date(facts.span.from) === format.date(facts.span.to) ? (
                      <span className="first-letter:uppercase">
                        {format.shortDay(facts.span.from)}
                      </span>
                    ) : (
                      <FormattedMessage
                        id="competitions.dates"
                        values={{
                          from: format.date(facts.span.from),
                          to: format.date(facts.span.to),
                        }}
                      />
                    )}
                  </span>
                </Link>
              </Fact>
              {facts.phase !== 'finished' && facts.next !== undefined ? (
                <Fact icon={<Clock />}>
                  <Link
                    to="/app/campeonatos/$competitionId/jogos"
                    params={params}
                    data-testid={`competition-${competition.id}-next`}
                    className={factLinkClass}
                  >
                    <span className="line-clamp-2">
                      <FormattedMessage
                        id="competitions.next"
                        values={{
                          date: format.shortDay(facts.next),
                          time: format.time(facts.next),
                        }}
                      />
                      {note(facts.next) === undefined ? null : (
                        <>
                          {dot}
                          {note(facts.next)}
                        </>
                      )}
                    </span>
                  </Link>
                </Fact>
              ) : null}
              {venueName === undefined || competition.venueId === undefined ? null : (
                <Fact icon={<MapPin />}>
                  <Link
                    to="/app/local/$venueId"
                    params={{ venueId: competition.venueId }}
                    data-testid={`competition-${competition.id}-venue`}
                    className={factLinkClass}
                  >
                    <span className="truncate">{venueName}</span>
                  </Link>
                </Fact>
              )}
              <Fact icon={<Users />}>
                <Link
                  to="/app/campeonatos/$competitionId/times"
                  params={params}
                  data-testid={`competition-${competition.id}-teams`}
                  className={cn(factLinkClass, 'shrink-0')}
                >
                  <FormattedMessage
                    id="competitions.teams"
                    values={{ count: competition.teams.length }}
                  />
                </Link>
                <span className="whitespace-pre text-text-muted">{dot}</span>
                <span className="truncate text-text-muted">
                  <FormattedMessage id="hub.size" values={{ size: competition.playersPerTeam }} />
                  {dot}
                  <CourtFormat format={competition.format} />
                </span>
              </Fact>
              <Fact icon={<ListChecks />}>
                <Link
                  to="/app/campeonatos/$competitionId/jogos"
                  params={params}
                  data-testid={`competition-${competition.id}-games`}
                  className={cn(factLinkClass, 'flex-1')}
                >
                  <Progress facts={facts} />
                </Link>
              </Fact>
              {competition.series && seriesName !== undefined ? (
                <Fact icon={<Layers />}>
                  <Link
                    to="/app/ligas/$seriesId"
                    params={{ seriesId: competition.series.seriesId }}
                    data-testid={`competition-${competition.id}-series`}
                    className={factLinkClass}
                  >
                    <span className="truncate">
                      <FormattedMessage
                        id="series.place"
                        values={{ name: seriesName, division: competition.series.division }}
                      />
                    </span>
                  </Link>
                </Fact>
              ) : null}
            </ul>
          </nav>
        </div>

        {facts.champion ? (
          /* The crowning: celebration register, so gold, and never near money. */
          <div
            className="flex min-h-14 items-center gap-3 bg-linear-to-r from-award-edge via-award-shine to-award-edge px-4 py-2 text-on-award"
            data-testid={`competition-${competition.id}-champion`}
          >
            <Trophy aria-hidden="true" className="size-5 shrink-0" />
            <TeamMark
              team={facts.champion}
              name={competitionTeamName(intl, competition, facts.champion)}
              size="sm"
              zoomable={false}
            />
            <span className="min-w-0 flex-1 truncate font-semibold">
              <span className="sr-only">
                {intl.formatMessage({ id: 'competitions.champion' })}
                {space}
              </span>
              {competitionTeamName(intl, competition, facts.champion)}
            </span>
          </div>
        ) : null}
      </article>
    </li>
  )
}
