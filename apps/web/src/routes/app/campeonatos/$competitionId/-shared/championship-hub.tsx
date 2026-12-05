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
import {
  ChevronDown,
  CircleDollarSign,
  Globe,
  History,
  Images,
  MapPin,
  LayoutDashboard,
  ListOrdered,
  Network,
  ScrollText,
  Shield,
  Table2,
  Workflow,
} from 'lucide-react'
import { useState, type ComponentType, type ReactNode } from 'react'
import { SlideTackle } from '@/components/icons/slide-tackle'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { chipClass } from '@/components/ui/chip'
import { Menu, MenuItem, MenuLink } from '@/components/ui/menu'
import { lazySheet } from '@/components/ui/sheet'
import { Tooltip } from '@/components/ui/tooltip'
import { useGroups, useMemberships, useVenues, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'
import { GroupMark, GroupPaint } from '../../../-shared/group-mark'
import { dot } from '@/lib/punctuation'
import { BackLink } from '../../../-shared/back-link'
import { HistoryControls } from '../../../-shared/history-controls'
import { HubBar, chipIconClass, hubIconClass, type HubBarItem } from '../../../-shared/hub-bar'
import { PlacesButton } from '../../../-shared/places/places-button'
import { PlacesSummary } from '../../../-shared/places/places-summary'
import { ScrollTop } from '../../../-shared/scroll-top'
import { CompetitionMenu } from '../../../-shared/competition-menu'
import { ChampionshipReview } from './review/championship-review'

/* The championship's venues and courts, opened from the pin or, on a narrow header, its menu. */
const placesSheet = lazySheet(() =>
  import('../../../-shared/places/places-sheet').then((module) => module.PlacesSheet),
)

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

type AreaLink = { area: ChampionshipArea; label: MessageKey; to: string }

const areaLinks = {
  overview: {
    area: 'overview',
    label: 'championship.area.overview',
    to: '/app/campeonatos/$competitionId',
  },
  table: {
    area: 'table',
    label: 'championship.area.table',
    to: '/app/campeonatos/$competitionId/tabela',
  },
  bracket: {
    area: 'bracket',
    label: 'championship.area.bracket',
    to: '/app/campeonatos/$competitionId/chave',
  },
  games: {
    area: 'games',
    label: 'championship.area.games.list',
    to: '/app/campeonatos/$competitionId/jogos',
  },
  schedule: {
    area: 'schedule',
    label: 'championship.area.schedule',
    to: '/app/campeonatos/$competitionId/agenda',
  },
  teams: {
    area: 'teams',
    label: 'championship.area.teams',
    to: '/app/campeonatos/$competitionId/times',
  },
  players: {
    area: 'players',
    label: 'championship.area.roster',
    to: '/app/campeonatos/$competitionId/jogadores',
  },
  scorers: {
    area: 'scorers',
    label: 'championship.area.scorers',
    to: '/app/campeonatos/$competitionId/artilharia',
  },
  discipline: {
    area: 'discipline',
    label: 'championship.area.discipline',
    to: '/app/campeonatos/$competitionId/disciplina',
  },
  stats: {
    area: 'stats',
    label: 'embedded.stats',
    to: '/app/campeonatos/$competitionId/estatisticas',
  },
  media: { area: 'media', label: 'media.area', to: '/app/campeonatos/$competitionId/midia' },
  ledger: { area: 'ledger', label: 'embedded.ledger', to: '/app/campeonatos/$competitionId/caixa' },
  history: {
    area: 'history',
    label: 'championship.area.history',
    to: '/app/campeonatos/$competitionId/historico',
  },
  rules: {
    area: 'rules',
    label: 'championship.area.rules',
    to: '/app/campeonatos/$competitionId/regras',
  },
  format: {
    area: 'format',
    label: 'championship.area.format',
    to: '/app/campeonatos/$competitionId/formato',
  },
} as const satisfies { [Area in ChampionshipArea]: AreaLink & { area: Area } }

/**
 * The areas in five tabs and a menu (architecture.md section 11, "The
 * championship's areas"). A tab is what someone opens on most visits: the
 * games, the standings, the teams, the numbers. Its other areas are views of
 * the same thing and sit in a second row under it. What is opened now and then
 * (media, the caixa, the history) and what only organizers set up (rules,
 * format) is behind "Mais". Every area keeps its own URL.
 */
const tabs = [
  {
    tab: 'overview',
    label: 'championship.area.overview',
    areas: ['overview'],
    Icon: LayoutDashboard,
  },
  {
    tab: 'games',
    label: 'championship.area.games',
    areas: ['games', 'schedule'],
    Icon: ListOrdered,
  },
  {
    tab: 'standings',
    label: 'championship.area.standings',
    areas: ['table', 'bracket'],
    Icon: Table2,
  },
  { tab: 'teams', label: 'championship.area.teams', areas: ['teams'], Icon: Shield },
  /* The people and their numbers are one place, as in the group and a pelada (section 11). */
  {
    tab: 'players',
    label: 'championship.area.players',
    areas: ['players', 'stats', 'scorers', 'discipline'],
    Icon: SlideTackle,
  },
] as const satisfies readonly {
  tab: string
  label: MessageKey
  areas: readonly ChampionshipArea[]
  Icon: AreaIcon
}[]
type AreaIcon = ComponentType<{ className?: string; 'aria-hidden'?: 'true' }>
const more = [
  'media',
  'ledger',
  'history',
  'rules',
  'format',
] as const satisfies readonly ChampionshipArea[]
/** The icons of the areas under "Mais", for the phone's bar, whose sheet lists them. */
const moreIcons: Record<(typeof more)[number], AreaIcon> = {
  media: Images,
  ledger: CircleDollarSign,
  history: History,
  rules: ScrollText,
  format: Workflow,
}

/*
 * The phone's bar holds four tabs and "Mais": the numbers stay on the bar and
 * the teams go under "Mais", as people open the numbers far more often. From
 * a tablet up every tab is in the header, in `tabs` order.
 */
const barOrder = [
  'overview',
  'games',
  'standings',
  'players',
  'teams',
] as const satisfies readonly (typeof tabs)[number]['tab'][]

/** Standings with one view are named by it: a league's "Tabela", a cup's "Chave". */
function labelOf(item: {
  tab: (typeof tabs)[number]['tab']
  label: MessageKey
  first: AreaLink
  links: readonly AreaLink[]
}): MessageKey {
  return item.tab === 'standings' && item.links.length === 1 ? item.first.label : item.label
}

/** A narrow header's tabs scroll sideways: the one open now is brought into view, never cut off. */
function revealInStrip(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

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
 * as tabs under it, grouped (see `tabs`). Only the areas its format has are
 * shown: no bracket for a league, no table for a knockout. Each area is its
 * own URL.
 */
export function ChampionshipHub({
  competition,
  area,
  fill = false,
  deep = false,
  children,
}: {
  competition: Competition
  area: ChampionshipArea
  /** A page under the area (a game): back returns to the area instead of leaving the championship. */
  deep?: boolean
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
  function visible(item: ChampionshipArea): boolean {
    switch (item) {
      case 'table':
        return hasTable
      case 'bracket':
        return hasBracket
      /* The caixa and the attributes are the group's: only its people see them. */
      case 'ledger':
      case 'players':
        return inGroup
      case 'media':
        /* Files are kept by a group: a championship without one has no media. Its people see them. */
        return competition.groupId !== undefined && seesMedia
      case 'format':
      case 'rules':
        return manages
      case 'overview':
      case 'games':
      case 'schedule':
      case 'teams':
      case 'scorers':
      case 'discipline':
      case 'stats':
      case 'history':
        return true
    }
  }
  const shownTabs = tabs.flatMap((item) => {
    const links: AreaLink[] = item.areas.filter(visible).map((each) => areaLinks[each])
    const first = links[0]
    return first === undefined ? [] : [{ ...item, first, links }]
  })
  const moreAreas = more.filter(visible)
  const moreLinks: AreaLink[] = moreAreas.map((each) => areaLinks[each])
  const currentTab = shownTabs.find((item) => item.links.some((link) => link.area === area))
  const currentMore = moreLinks.find((link) => link.area === area)
  const publicLabel = intl.formatMessage({ id: 'competition.public.open' })
  const params = { competitionId: competition.id }
  /** A tab's icon; standings that are only a bracket show one. */
  function iconOf(item: (typeof shownTabs)[number], className: string): ReactNode {
    const Icon = item.tab === 'standings' && item.first.area === 'bracket' ? Network : item.Icon
    return <Icon aria-hidden="true" className={className} />
  }
  const barItems: HubBarItem[] = [
    ...barOrder.flatMap((tab) => {
      const item = shownTabs.find((each) => each.tab === tab)
      return item === undefined
        ? []
        : [
            {
              id: item.tab,
              label: intl.formatMessage({ id: labelOf(item) }),
              icon: iconOf(item, hubIconClass),
              link: { to: item.first.to, params },
              current: item === currentTab,
            },
          ]
    }),
    ...moreAreas.map((each) => {
      const link = areaLinks[each]
      const Icon = moreIcons[each]
      return {
        id: link.area,
        label: intl.formatMessage({ id: link.label }),
        icon: <Icon aria-hidden="true" className={hubIconClass} />,
        link: { to: link.to, params },
        current: link.area === area,
      }
    }),
  ]
  const preset = presetIds.find((id) => id === competition.preset)
  const [placesOpen, setPlacesOpen] = useState(false)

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
            {/*
              Two rows at most, as in a pelada's header (C10.3): the name with
              the tools right beside it, then what kind of championship it is,
              where it stands and where it is played. How it is played lives
              in its rules.
            */}
            <div className="flex min-h-16 min-w-0 flex-1 items-center gap-2 px-4 py-1 @2xl/hub:px-8">
              {deep ? (
                <BackLink to={areaLinks[area].to} params={params} />
              ) : (
                <BackLink
                  leave={`/app/campeonatos/${competition.id}`}
                  {...(competition.groupId === undefined
                    ? { to: '/app' as const }
                    : {
                        to: '/app/grupo/$groupId/campeonatos' as const,
                        params: { groupId: competition.groupId },
                      })}
                />
              )}
              {/* A phone keeps the room for the title: the colour already says whose it is. */}
              {group ? <GroupMark group={group} onHeader className="@max-lg/hub:hidden" /> : null}
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-0.5">
                  {/* The name may take two lines where the tools leave it little room, rather than be cut. */}
                  <h1 className="line-clamp-2 min-w-0 font-display text-xl leading-tight break-words uppercase @lg/hub:line-clamp-1 @lg/hub:text-2xl">
                    {competition.name}
                  </h1>
                  <div className="flex shrink-0 items-center gap-0.5" data-testid="hub-tools">
                    {manages ? <ChampionshipReview competition={competition} /> : null}
                    {/* Where the row is narrow, the places are in the menu beside it. */}
                    {manages ? (
                      <span className="flex @max-lg/hub:hidden">
                        <PlacesButton
                          target={{ kind: 'competition', competition }}
                          open={{
                            onOpen: () => {
                              setPlacesOpen(true)
                            },
                            onIntent: placesSheet.preload,
                          }}
                        />
                      </span>
                    ) : null}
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
                      <CompetitionMenu
                        competition={competition}
                        groupId={competition.groupId}
                        leave
                      >
                        <MenuItem
                          testId="competition-places"
                          icon={<MapPin className="size-4" />}
                          onSelect={() => {
                            setPlacesOpen(true)
                          }}
                        >
                          <FormattedMessage id="places.open" />
                        </MenuItem>
                      </CompetitionMenu>
                    ) : null}
                  </div>
                  <div className="ml-auto hidden shrink-0 items-center @2xl/hub:flex">
                    <HistoryControls />
                  </div>
                </div>
                <div
                  className="flex min-h-5 min-w-0 items-center text-xs text-text-muted"
                  data-testid="hub-facts"
                >
                  <Badge
                    tone={competition.status === 'finished' ? 'neutral' : 'positive'}
                    className="mr-2 shrink-0"
                  >
                    <FormattedMessage id={`competitions.status.${competition.status}`} />
                  </Badge>
                  {preset ? (
                    <span className="min-w-0 truncate">
                      <FormattedMessage id={`preset.${preset}.name`} />
                    </span>
                  ) : null}
                  {/* Apart from the line, so "+1" is never cut off with it. */}
                  {venue ? (
                    <>
                      {preset ? <span className="whitespace-pre">{dot}</span> : null}
                      <PlacesSummary
                        places={competitionPlaces(competition)}
                        venues={venues}
                        main="main"
                      />
                    </>
                  ) : null}
                  {/* Undo and redo take the end of this row where the title's has no room. */}
                  <div className="ml-auto flex shrink-0 items-center @2xl/hub:hidden">
                    <HistoryControls />
                  </div>
                </div>
              </div>
            </div>
            <nav
              aria-label={intl.formatMessage({ id: 'championship.areas' })}
              /* On a phone the tabs are the bottom bar (`HubBar`); five tabs and "Mais" fit from a tablet up. */
              className="scroll-strip hidden gap-1.5 overflow-x-auto px-4 md:flex md:flex-wrap @2xl/hub:px-8"
            >
              {shownTabs.map((item) => {
                const active = item === currentTab
                return (
                  <Link
                    key={item.tab}
                    to={item.first.to}
                    params={{ competitionId: competition.id }}
                    /* A move between areas is not a step back: the header's arrow and the browser's leave the hub. */
                    replace
                    /* The router would call the overview current on every area under it. */
                    activeOptions={{ exact: true }}
                    aria-current={active ? (item.first.area === area ? 'page' : 'true') : undefined}
                    ref={active ? revealInStrip : undefined}
                    data-testid={`tab-${item.tab}`}
                    className={chipClass(active)}
                  >
                    {iconOf(item, chipIconClass)}
                    <FormattedMessage id={labelOf(item)} />
                  </Link>
                )
              })}
              {moreLinks.length === 0 ? null : (
                <Menu
                  align="start"
                  trigger={
                    <button
                      type="button"
                      ref={currentMore ? revealInStrip : undefined}
                      data-testid="tab-more"
                      aria-current={currentMore ? 'true' : undefined}
                      className={chipClass(currentMore !== undefined)}
                    >
                      {/* Inside "Mais", the area open now names the tab, so it is never lost. */}
                      <FormattedMessage id={currentMore?.label ?? 'championship.area.more'} />
                      <ChevronDown aria-hidden="true" className="size-4" />
                    </button>
                  }
                >
                  {moreLinks.map((link) => (
                    <MenuLink
                      key={link.area}
                      testId={`area-${link.area}`}
                      link={
                        <Link
                          to={link.to}
                          params={{ competitionId: competition.id }}
                          replace
                          activeOptions={{ exact: true }}
                          aria-current={link.area === area ? 'page' : undefined}
                        />
                      }
                    >
                      <FormattedMessage id={link.label} />
                    </MenuLink>
                  ))}
                </Menu>
              )}
            </nav>
            {currentTab && currentTab.links.length > 1 ? (
              <nav
                aria-label={intl.formatMessage({ id: currentTab.label })}
                className="scroll-strip -mb-2 flex gap-4 overflow-x-auto px-4 @2xl/hub:px-8"
              >
                {currentTab.links.map((link) => (
                  <Link
                    key={link.area}
                    to={link.to}
                    params={{ competitionId: competition.id }}
                    replace
                    activeOptions={{ exact: true }}
                    aria-current={link.area === area ? 'page' : undefined}
                    data-testid={`area-${link.area}`}
                    className={cn(
                      'inline-flex min-h-11 shrink-0 items-center border-b-2 text-sm font-semibold whitespace-nowrap md:min-h-9',
                      link.area === area
                        ? 'border-action text-text'
                        : 'border-transparent text-text-muted hover:text-text',
                    )}
                  >
                    <FormattedMessage id={link.label} />
                  </Link>
                ))}
              </nav>
            ) : null}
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
      <HubBar label={intl.formatMessage({ id: 'championship.areas' })} items={barItems} />
      {manages ? (
        <placesSheet.Sheet
          open={placesOpen}
          onOpenChange={setPlacesOpen}
          target={{ kind: 'competition', competition }}
        />
      ) : null}
    </div>
  )
}
