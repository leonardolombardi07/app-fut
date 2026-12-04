import {
  GroupId,
  competitionPlaces,
  placeCourts,
  presetIds,
  type Competition,
  type Court,
  isTableStage,
  isBracketStage,
  teamRoster,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { Globe } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { chipClass } from '@/components/ui/chip'
import { Tooltip } from '@/components/ui/tooltip'
import { useGroups, useMemberships, useVenues, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'
import { GroupMark, GroupPaint } from '../../../-shared/group-mark'
import { dot } from '@/lib/punctuation'
import { BackLink } from '../../../-shared/back-link'
import { HistoryControls } from '../../../-shared/history-controls'
import { PlacesButton } from '../../../-shared/places/places-button'
import { ScrollTop } from '../../../-shared/scroll-top'
import { CompetitionMenu } from '../../../-shared/competition-menu'
import { ChampionshipReview } from './review/championship-review'

export type ChampionshipArea =
  | 'overview'
  | 'table'
  | 'bracket'
  | 'games'
  | 'schedule'
  | 'teams'
  | 'players'
  | 'scorers'
  | 'discipline'
  | 'stats'
  | 'media'
  | 'ledger'
  | 'history'
  | 'rules'
  | 'format'

const areas = [
  { area: 'overview', label: 'championship.area.overview', to: '/app/campeonatos/$competitionId' },
  { area: 'table', label: 'championship.area.table', to: '/app/campeonatos/$competitionId/tabela' },
  {
    area: 'bracket',
    label: 'championship.area.bracket',
    to: '/app/campeonatos/$competitionId/chave',
  },
  { area: 'games', label: 'championship.area.games', to: '/app/campeonatos/$competitionId/jogos' },
  {
    area: 'schedule',
    label: 'championship.area.schedule',
    to: '/app/campeonatos/$competitionId/agenda',
  },
  { area: 'teams', label: 'championship.area.teams', to: '/app/campeonatos/$competitionId/times' },
  {
    area: 'players',
    label: 'championship.area.players',
    to: '/app/campeonatos/$competitionId/jogadores',
  },
  {
    area: 'scorers',
    label: 'championship.area.scorers',
    to: '/app/campeonatos/$competitionId/artilharia',
  },
  {
    area: 'discipline',
    label: 'championship.area.discipline',
    to: '/app/campeonatos/$competitionId/disciplina',
  },
  {
    area: 'stats',
    label: 'embedded.stats',
    to: '/app/campeonatos/$competitionId/estatisticas',
  },
  {
    area: 'media',
    label: 'media.area',
    to: '/app/campeonatos/$competitionId/midia',
  },
  {
    area: 'ledger',
    label: 'embedded.ledger',
    to: '/app/campeonatos/$competitionId/caixa',
  },
  {
    area: 'history',
    label: 'championship.area.history',
    to: '/app/campeonatos/$competitionId/historico',
  },
  {
    area: 'rules',
    label: 'championship.area.rules',
    to: '/app/campeonatos/$competitionId/regras',
  },
  {
    area: 'format',
    label: 'championship.area.format',
    to: '/app/campeonatos/$competitionId/formato',
  },
] as const satisfies readonly { area: ChampionshipArea; label: MessageKey; to: string }[]

/** Whether this person organizes the championship: an admin of its group. */
export function useManages(competition: Competition): boolean {
  const viewer = useViewer()
  /* A competition without a group has no organizer here: nobody matches. */
  const memberships = useMemberships(competition.groupId ?? GroupId.parse('none'))
  return (
    competition.groupId !== undefined &&
    memberships.some((row) => row.playerId === viewer.playerId && row.role === 'admin')
  )
}

/**
 * The courts games can be put on: those in use at each of its venues. With
 * more than one venue, each court's name says which venue it is at.
 */
export function useCourts(competition: Competition): readonly Court[] {
  const venues = useVenues()
  const listed = placeCourts(venues, competitionPlaces(competition))
  if (listed.length <= 1) return listed[0]?.courts ?? []
  return listed.flatMap(({ venue, courts }) =>
    courts.map((court) => ({ ...court, name: `${venue.name}${dot}${court.name}` })),
  )
}

/**
 * The frame of one championship: its name, facts and status, with its areas
 * as chips at the side. Only the areas its format has are shown: no bracket
 * for a league, no table for a knockout. Each area is its own URL.
 */
export function ChampionshipHub({
  competition,
  area,
  fill = false,
  children,
}: {
  competition: Competition
  area: ChampionshipArea
  /** The area takes exactly the screen's height on wide screens, as a board does. */
  fill?: boolean
  children: ReactNode
}) {
  const intl = useIntl()
  const venues = useVenues()
  const manages = useManages(competition)
  /* An open championship belongs to no group, and wears none. */
  const group = useGroups().find((row) => row.id === competition.groupId)
  const venue = venues.find((row) => row.id === competition.venueId)
  const hasTable = competition.stages.some(isTableStage)
  const hasBracket = competition.stages.some(isBracketStage)
  const viewer = useViewer()
  /* The caixa is the group's: only its people have one to open. */
  const inGroup = useMemberships(competition.groupId ?? GroupId.parse('none')).some(
    (row) => row.playerId === viewer.playerId,
  )
  const seesMedia =
    inGroup || competition.teams.some((team) => teamRoster(team).includes(viewer.playerId))
  const shown = areas.filter(
    (item) =>
      (item.area !== 'table' || hasTable) &&
      (item.area !== 'ledger' || inGroup) &&
      /* Attributes are the group's, like its caixa. */
      (item.area !== 'players' || inGroup) &&
      /* Files are kept by a group: a championship without one has no media. Its people see them. */
      (item.area !== 'media' || (competition.groupId !== undefined && seesMedia)) &&
      (item.area !== 'bracket' || hasBracket) &&
      ((item.area !== 'format' && item.area !== 'rules') || manages),
  )
  const publicLabel = intl.formatMessage({ id: 'competition.public.open' })
  const preset = presetIds.find((id) => id === competition.preset)

  return (
    <div className={cn('@container/hub', fill && 'md:flex md:h-dvh md:flex-col')}>
      {/*
       * The hub lays out for the width it gets, not the window's: a side panel
       * beside it can leave a wide window with a narrow column.
       */}
      <GroupPaint
        colour={group?.colour}
        className="z-20 shrink-0 border-b border-border bg-surface"
      >
        <header>
          <div className="flex w-full flex-col gap-1 pb-2">
            <div className="flex min-h-16 min-w-0 flex-1 items-center gap-2 px-4 @2xl/hub:px-8">
              <BackLink
                {...(competition.groupId === undefined
                  ? { to: '/app' as const }
                  : {
                      to: '/app/grupo/$groupId/campeonatos' as const,
                      params: { groupId: competition.groupId },
                    })}
              />
              {/* A phone keeps the room for the title: the colour already says whose it is. */}
              {group ? <GroupMark group={group} onHeader className="@max-lg/hub:hidden" /> : null}
              <div className="min-w-0 flex-1">
                <h1 className="flex items-center gap-2 font-display text-2xl leading-tight uppercase">
                  <span className="truncate">{competition.name}</span>
                  <Badge tone={competition.status === 'finished' ? 'neutral' : 'positive'}>
                    <FormattedMessage id={`competitions.status.${competition.status}`} />
                  </Badge>
                </h1>
                <p className="truncate text-xs text-text-muted" data-testid="hub-facts">
                  {preset ? (
                    <>
                      <FormattedMessage id={`preset.${preset}.name`} />
                      {dot}
                    </>
                  ) : null}
                  <FormattedMessage id="hub.size" values={{ size: competition.playersPerTeam }} />
                  {dot}
                  <FormattedMessage
                    id="hub.minutes"
                    values={{ minutes: competition.matchMinutes }}
                  />
                  {venue ? (
                    <>
                      {dot}
                      {venue.name}
                    </>
                  ) : null}
                </p>
              </div>
              {manages ? <ChampionshipReview competition={competition} /> : null}
              <HistoryControls />
              {manages ? <PlacesButton target={{ kind: 'competition', competition }} /> : null}
              <Tooltip label={publicLabel}>
                <Link
                  to="/c/$competitionId"
                  params={{ competitionId: competition.id }}
                  aria-label={publicLabel}
                  data-testid="competition-public"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-muted"
                >
                  <Globe aria-hidden="true" />
                </Link>
              </Tooltip>
              {manages && competition.groupId !== undefined ? (
                <CompetitionMenu competition={competition} groupId={competition.groupId} leave />
              ) : null}
            </div>
            <nav
              aria-label={intl.formatMessage({ id: 'championship.areas' })}
              /*
               * A phone scrolls the areas sideways in one row instead of stacking them into a tall header.
               * There are too many to sit beside the title at any width: they always go under it.
               */
              className="scroll-strip flex gap-1.5 overflow-x-auto px-4 max-md:[&>*]:shrink-0 md:flex-wrap @2xl/hub:px-8"
            >
              {shown.map((item) => (
                <Link
                  key={item.area}
                  to={item.to}
                  params={{ competitionId: competition.id }}
                  aria-current={item.area === area ? 'page' : undefined}
                  data-testid={`area-${item.area}`}
                  className={cn(chipClass(item.area === area), 'max-md:px-3')}
                >
                  <FormattedMessage id={item.label} />
                </Link>
              ))}
            </nav>
          </div>
        </header>
      </GroupPaint>
      <main
        className={cn(
          'pb-nav flex w-full flex-col gap-4 px-4 pt-4 @2xl/hub:px-8 md:pb-10',
          fill && 'md:min-h-0 md:flex-1 md:overflow-y-auto md:pb-3',
        )}
      >
        {children}
      </main>
      {fill ? null : <ScrollTop />}
    </div>
  )
}
