import { isTableStage, presetIds, type Competition } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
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
import { chipClass } from '@/components/ui/chip'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { FormatPreview } from '@/lib/competition/format-preview'
import { useFormat } from '@/lib/format'
import { dot, space } from '@/lib/punctuation'
import { type CompetitionFacts } from './use-competition-facts'

type Area = { label: MessageKey; to: string; testId: string }

/* The overview is the card itself: its title leads there. */
const tableArea = {
  label: 'championship.area.table',
  to: '/app/campeonatos/$competitionId/tabela',
  testId: 'table',
} as const satisfies Area
const bracketArea = {
  label: 'championship.area.bracket',
  to: '/app/campeonatos/$competitionId/chave',
  testId: 'bracket',
} as const satisfies Area
const otherAreas = [
  {
    label: 'championship.area.games',
    to: '/app/campeonatos/$competitionId/jogos',
    testId: 'games',
  },
  {
    label: 'championship.area.scorers',
    to: '/app/campeonatos/$competitionId/artilharia',
    testId: 'scorers',
  },
] as const satisfies readonly Area[]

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

/** How far the championship is, as a bar beside the count, so lists can be read at a glance. */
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
 * One championship in the list: its name and shape, when and where it is
 * played, how far it has gone, a way into its main areas, and its champion.
 *
 * The whole card opens the championship: the title's link stretches over it,
 * and the area chips sit above that layer as links of their own.
 */
export function CompetitionCard({
  competition,
  facts,
  venueName,
  seriesName,
  menu,
}: {
  competition: Competition
  facts: CompetitionFacts
  venueName: string | undefined
  /** The league it is a division of, if any: a championship like the others, with a way there. */
  seriesName: string | undefined
  /** The "more" menu beside the name, for the group's organizers. */
  menu?: ReactNode
}) {
  const intl = useIntl()
  const format = useFormat()
  const preset = presetIds.find((id) => id === competition.preset)
  const areas: readonly Area[] = [
    competition.stages.some(isTableStage) ? tableArea : bracketArea,
    ...otherAreas,
  ]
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
                  data-testid={`competition-${competition.id}`}
                  className="line-clamp-2 outline-none after:absolute after:inset-0 after:rounded-2xl"
                >
                  {competition.name}
                </Link>
              </h3>
              {/* The status sits on this line, not beside the name, so a long name keeps the width. */}
              <span className="flex min-w-0 items-center gap-2 text-sm text-text-muted">
                <FormatPreview stages={competition.stages} teams={competition.teams.length} />
                <span className="min-w-0">
                  {preset ? <FormattedMessage id={`preset.${preset}.name`} /> : null}
                </span>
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

          <ul className="flex flex-col gap-1 text-sm">
            <Fact icon={<CalendarDays />}>
              {facts.span === undefined ? (
                <FormattedMessage id="competitions.dates.none" />
              ) : format.date(facts.span.from) === format.date(facts.span.to) ? (
                <span className="first-letter:uppercase">{format.shortDay(facts.span.from)}</span>
              ) : (
                <FormattedMessage
                  id="competitions.dates"
                  values={{ from: format.date(facts.span.from), to: format.date(facts.span.to) }}
                />
              )}
            </Fact>
            {facts.phase !== 'finished' && facts.next !== undefined ? (
              <Fact icon={<Clock />}>
                <FormattedMessage
                  id="competitions.next"
                  values={{
                    date: format.shortDay(facts.next),
                    time: format.time(facts.next),
                  }}
                />
              </Fact>
            ) : null}
            {venueName === undefined ? null : <Fact icon={<MapPin />}>{venueName}</Fact>}
            <Fact icon={<Users />}>
              <FormattedMessage
                id="competitions.teams"
                values={{ count: competition.teams.length }}
              />
              {dot}
              <FormattedMessage id="hub.size" values={{ size: competition.playersPerTeam }} />
              {dot}
              <FormattedMessage id={`format.${competition.format}`} />
            </Fact>
            <Fact icon={<ListChecks />}>
              <Progress facts={facts} />
            </Fact>
          </ul>

          <nav
            /* Named after its championship: a list of cards has many of these. */
            aria-label={intl.formatMessage(
              { id: 'competitions.areas' },
              { name: competition.name },
            )}
            className="relative z-10 mt-auto flex flex-wrap gap-1.5"
          >
            {areas.map((area) => (
              <Link
                key={area.testId}
                to={area.to}
                params={params}
                data-testid={`competition-${competition.id}-${area.testId}`}
                className={cn(chipClass(false), 'px-3')}
              >
                <FormattedMessage id={area.label} />
              </Link>
            ))}
            {competition.series && seriesName !== undefined ? (
              <Link
                to="/app/ligas/$seriesId"
                params={{ seriesId: competition.series.seriesId }}
                data-testid={`competition-${competition.id}-series`}
                className={cn(chipClass(false), 'px-3')}
              >
                <Layers aria-hidden="true" className="size-4" />
                <FormattedMessage
                  id="series.place"
                  values={{ name: seriesName, division: competition.series.division }}
                />
              </Link>
            ) : null}
          </nav>
        </div>

        {facts.champion ? (
          /* The crowning: celebration register, so gold, and never near money. */
          <div
            className="flex min-h-14 items-center gap-3 bg-linear-to-r from-award-edge via-award-shine to-award-edge px-4 py-2 text-on-award"
            data-testid={`competition-${competition.id}-champion`}
          >
            <Trophy aria-hidden="true" className="size-5 shrink-0" />
            <TeamBadge
              colours={facts.champion.colours}
              picture={teamPicture(facts.champion)}
              name={facts.champion.name}
              size="sm"
            />
            <span className="min-w-0 flex-1 truncate font-semibold">
              <span className="sr-only">
                {intl.formatMessage({ id: 'competitions.champion' })}
                {space}
              </span>
              {facts.champion.name}
            </span>
          </div>
        ) : null}
      </article>
    </li>
  )
}
