import {
  GroupId,
  competitionPlaces,
  placeCourts,
  type Competition,
  type Court,
  isTableStage,
  isBracketStage,
  teamRoster,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { ChevronDown, CornerUpLeft, Globe, MapPin } from 'lucide-react'
import { useRef, useState, type ComponentType, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { chipClass } from '@/components/ui/chip'
import { Menu, MenuItem, MenuLink } from '@/components/ui/menu'
import { lazySheet } from '@/components/ui/sheet'
import { StripArrows } from '@/components/ui/strip-arrows'
import { Tooltip } from '@/components/ui/tooltip'
import { useGroups, useMemberships, useVenues, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'
import { GroupMark } from '../../../-shared/group-mark'
import { dot } from '@/lib/punctuation'
import { BackLink } from '../../../-shared/back-link'
import { HubBar, chipIconClass, hubIconClass, type HubBarItem } from '../../../-shared/hub-bar'
import { foldAttribute, foldedTools } from '../../../-shared/hub-fold'
import { PlacesButton } from '../../../-shared/places/places-button'
import { ScrollTop } from '../../../-shared/scroll-top'
import { CompetitionMenu } from '../../../-shared/competition-menu'
import { ChampionshipReview, ChampionshipReviewItem } from './review/championship-review'
import { HubFacts } from './hub-facts'
import {
  BracketIcon,
  FormatIcon,
  HistoryIcon,
  LedgerIcon,
  MatchesIcon,
  MediaIcon,
  OverviewIcon,
  PlayersIcon,
  RulesIcon,
  ScheduleIcon,
  StatsTableIcon,
  TeamsIcon,
} from '../../../-shared/destination-icons'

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

/** (architecture.md 11 "The championship's areas") */
const tabs = [
  {
    tab: 'overview',
    label: 'championship.area.overview',
    areas: ['overview'],
    Icon: OverviewIcon,
  },
  {
    tab: 'games',
    label: 'championship.area.games',
    areas: ['games', 'schedule'],
    Icon: MatchesIcon,
  },
  {
    tab: 'standings',
    label: 'championship.area.standings',
    areas: ['table', 'bracket'],
    Icon: StatsTableIcon,
  },
  { tab: 'teams', label: 'championship.area.teams', areas: ['teams'], Icon: TeamsIcon },
  {
    tab: 'players',
    label: 'championship.area.players',
    areas: ['players'],
    Icon: PlayersIcon,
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
const moreIcons: Record<(typeof more)[number], AreaIcon> = {
  media: MediaIcon,
  ledger: LedgerIcon,
  history: HistoryIcon,
  rules: RulesIcon,
  format: FormatIcon,
}

/** The views inside a tab ("Lista" and "Agenda" under Jogos). */
const viewIcons: Partial<Record<ChampionshipArea, AreaIcon>> = {
  games: MatchesIcon,
  schedule: ScheduleIcon,
  table: StatsTableIcon,
  bracket: BracketIcon,
}

/*
 * On a wide hub the areas under "Mais" come out as chips, one by one as the
 * header has room for them, the last first to fold back. By the hub's width,
 * not the window's: a side panel narrows it. A menu's items are portalled out
 * of the hub, where its width cannot reach them, so each range of widths has
 * its own "Mais" with what is still folded. Literal classes, for Tailwind.
 */
const chipFrom = [
  'hidden @4xl/hub:inline-flex',
  'hidden @5xl/hub:inline-flex',
  'hidden @6xl/hub:inline-flex',
  'hidden @7xl/hub:inline-flex',
  'hidden @7xl/hub:inline-flex',
] as const
const moreUntil = [
  '@4xl/hub:hidden',
  'hidden @4xl/hub:inline-flex @5xl/hub:hidden',
  'hidden @5xl/hub:inline-flex @6xl/hub:hidden',
  'hidden @6xl/hub:inline-flex @7xl/hub:hidden',
] as const

/* The phone's bar holds four tabs and "Mais": the teams go under "Mais". */
const barOrder = [
  'overview',
  'games',
  'standings',
  'players',
  'teams',
] as const satisfies readonly (typeof tabs)[number]['tab'][]

function ViewIcon({ area }: { area: ChampionshipArea }) {
  const Icon = viewIcons[area]
  return Icon === undefined ? null : <Icon aria-hidden="true" className="mr-1.5 size-4" />
}

/*
 * The header's tools fold by the room the title block gets (the `title`
 * container), as a pelada's do: the name keeps about 12rem, and the places
 * fold first, then the data review, then the public page. "..." stays for an
 * organizer (deleting is in it) and lists what is folded. A phone keeps only
 * "...": the name needs the room more. Literal classes, for Tailwind.
 */
const headerTools = ['public', 'review', 'places'] as const
type HeaderTool = (typeof headerTools)[number]
const shownFrom = {
  public: 'hidden sm:@2xs/title:flex',
  review: 'hidden sm:@xs/title:flex',
  places: 'hidden sm:@sm/title:flex',
} as const satisfies Record<HeaderTool, string>

/** Standings with one view are named by it: a league's "Tabela", a cup's "Chave". */
function labelOf(item: {
  tab: (typeof tabs)[number]['tab']
  label: MessageKey
  first: AreaLink
  links: readonly AreaLink[]
}): MessageKey {
  return item.tab === 'standings' && item.links.length === 1 ? item.first.label : item.label
}

/** A narrow header's tabs scroll sideways: the one open now is brought into view. */
function revealInStrip(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

/** An admin of its group. */
export function useManages(competition: Competition): boolean {
  const viewer = useViewer()
  /* A competition without a group has no organizer here: nobody matches. */
  const memberships = useMemberships(competition.groupId ?? GroupId.parse('none'))
  return (
    competition.groupId !== undefined &&
    memberships.some((row) => row.playerId === viewer.playerId && row.role === 'admin')
  )
}

/** With more than one venue, each court's name says which venue it is at. */
export function useCourts(competition: Competition): readonly Court[] {
  const venues = useVenues()
  const listed = placeCourts(venues, competitionPlaces(competition))
  if (listed.length <= 1) return listed[0]?.courts ?? []
  return listed.flatMap(({ venue, courts }) =>
    courts.map((court) => ({ ...court, name: `${venue.name}${dot}${court.name}` })),
  )
}

export function ChampionshipHub({
  competition,
  area,
  standings,
  fill = false,
  deep = false,
  children,
}: {
  competition: Competition
  area: ChampionshipArea
  /** The view of the phase being played, where the standings tab leads. */
  standings?: 'table' | 'bracket' | undefined
  /** A page under the area (a game): back returns to the area instead of leaving the championship. */
  deep?: boolean
  /** The area takes exactly the screen's height on wide screens. */
  fill?: boolean
  children: ReactNode
}) {
  const intl = useIntl()
  const venues = useVenues()
  const manages = useManages(competition)
  const group = useGroups().find((row) => row.id === competition.groupId)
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
      case 'ledger':
        return inGroup
      case 'media':
        /* Files are kept by a group: a championship without one has no media. Its people see them. */
        return competition.groupId !== undefined && seesMedia
      case 'format':
      case 'rules':
        return manages
      /* Jogadores is everyone's: someone from outside reads names and numbers, not attributes. */
      case 'overview':
      case 'games':
      case 'schedule':
      case 'teams':
      case 'players':
      case 'scorers':
      case 'discipline':
      case 'stats':
      case 'history':
        return true
    }
  }
  const shownTabs = tabs.flatMap((item) => {
    const links: AreaLink[] = item.areas.filter(visible).map((each) => areaLinks[each])
    const first =
      (item.tab === 'standings'
        ? links.find((link) => link.area === area || link.area === standings)
        : undefined) ?? links[0]
    return first === undefined ? [] : [{ ...item, first, links }]
  })
  const moreAreas = more.filter(visible)
  const moreLinks = moreAreas.map((each) => areaLinks[each])
  const currentTab = shownTabs.find((item) => item.links.some((link) => link.area === area))
  const publicLabel = intl.formatMessage({ id: 'competition.public.open' })
  const params = { competitionId: competition.id }
  /** Standings that are only a bracket show one. */
  function iconOf(item: (typeof shownTabs)[number], className: string): ReactNode {
    const Icon =
      item.tab === 'standings' && item.links.length === 1 && item.first.area === 'bracket'
        ? BracketIcon
        : item.Icon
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
  const [placesOpen, setPlacesOpen] = useState(false)
  const toolsRef = useRef<HTMLDivElement>(null)
  const [folded, setFolded] = useState<ReadonlySet<HeaderTool>>(new Set(headerTools))

  return (
    <div
      className={cn('@container/hub', fill && 'md:flex md:h-dvh md:flex-col')}
      /* A game is worked on from its back arrow: no bottom bar under it on a phone. */
      {...(deep ? { 'data-no-bar': '' } : {})}
    >
      {/* Plain in every group, as the group's own header is: the group's colour stays in its mark. */}
      <div className="z-20 shrink-0 border-b border-border bg-surface">
        <header>
          <div className="flex w-full flex-col md:gap-1 md:pb-2">
            <div className="flex min-h-14 min-w-0 flex-1 items-center gap-2 px-4 py-1 @lg/hub:min-h-16 @2xl/hub:px-8">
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
              {/* A phone keeps the room for the title. */}
              {group ? <GroupMark group={group} onHeader className="@max-lg/hub:hidden" /> : null}
              <div className="hub-title @container/title min-w-0 flex-1">
                <h1 className="col-start-1 row-start-1 line-clamp-2 min-w-0 font-display break-words text-xl leading-tight uppercase @lg/hub:text-2xl">
                  {competition.name}
                </h1>
                <div
                  ref={toolsRef}
                  className="col-start-3 row-span-2 row-start-1 flex shrink-0 items-center @lg/hub:col-start-2 @lg/hub:row-span-1 @lg/hub:gap-0.5"
                  data-testid="hub-tools"
                >
                  {/* First, as sharing is on a pelada; folded, it is in "..." and "Detalhes". */}
                  <span {...foldAttribute('public')} className={shownFrom.public}>
                    <Tooltip label={publicLabel}>
                      <Link
                        to="/c/$address"
                        params={{ address: competition.slug ?? competition.id }}
                        aria-label={publicLabel}
                        data-testid="competition-public"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-muted sm:size-9 [&>svg]:size-4.5"
                      >
                        <Globe aria-hidden="true" />
                      </Link>
                    </Tooltip>
                  </span>
                  {manages ? (
                    <>
                      <span {...foldAttribute('review')} className={shownFrom.review}>
                        <ChampionshipReview competition={competition} />
                      </span>
                      <span {...foldAttribute('places')} className={shownFrom.places}>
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
                    </>
                  ) : null}
                  {manages && competition.groupId !== undefined ? (
                    <CompetitionMenu
                      competition={competition}
                      groupId={competition.groupId}
                      leave
                      className="sm:size-9 [&>svg]:size-4.5"
                      onOpenChange={(open) => {
                        if (open) setFolded(foldedTools(toolsRef.current, headerTools))
                      }}
                    >
                      {folded.has('public') ? (
                        <MenuLink
                          testId="competition-public-item"
                          icon={<Globe className="size-4" />}
                          link={
                            <Link
                              to="/c/$address"
                              params={{ address: competition.slug ?? competition.id }}
                            />
                          }
                        >
                          {publicLabel}
                        </MenuLink>
                      ) : null}
                      {folded.has('review') ? (
                        <ChampionshipReviewItem competition={competition} />
                      ) : null}
                      {folded.has('places') ? (
                        <MenuItem
                          testId="competition-places"
                          icon={<MapPin className="size-4" />}
                          onSelect={() => {
                            setPlacesOpen(true)
                          }}
                        >
                          <FormattedMessage id="places.open" />
                        </MenuItem>
                      ) : null}
                    </CompetitionMenu>
                  ) : null}
                </div>
                <HubFacts competition={competition} venues={venues} />
              </div>
            </div>
            <nav
              aria-label={intl.formatMessage({ id: 'championship.areas' })}
              /* On a phone the tabs are the bottom bar (`HubBar`); five tabs and "Mais" fit from a tablet up. */
              /* A game's page has one header: its arrow back to the games, no tabs over it. */
              className={cn(
                'scroll-strip hidden gap-1.5 overflow-x-auto px-4 @2xl/hub:px-8',
                !deep && 'md:flex',
              )}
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
              {moreLinks.map((link, index) => {
                const Icon = moreIcons[link.area]
                return (
                  <Link
                    key={link.area}
                    to={link.to}
                    params={{ competitionId: competition.id }}
                    replace
                    activeOptions={{ exact: true }}
                    aria-current={link.area === area ? 'page' : undefined}
                    ref={link.area === area ? revealInStrip : undefined}
                    data-testid={`tab-${link.area}`}
                    className={cn(chipClass(link.area === area), chipFrom[index])}
                  >
                    <Icon aria-hidden="true" className={chipIconClass} />
                    <FormattedMessage id={link.label} />
                  </Link>
                )
              })}
              {moreUntil.slice(0, moreLinks.length).map((range, from) => {
                const folded = moreLinks.slice(from)
                const current = folded.find((link) => link.area === area)
                return (
                  <Menu
                    key={range}
                    align="start"
                    trigger={
                      <button
                        type="button"
                        ref={current ? revealInStrip : undefined}
                        data-testid="tab-more"
                        aria-current={current ? 'true' : undefined}
                        className={cn(chipClass(current !== undefined), range)}
                      >
                        {/* Inside "Mais", the area open now names the tab, so it is never lost. */}
                        <FormattedMessage id={current?.label ?? 'championship.area.more'} />
                        <ChevronDown aria-hidden="true" className="size-4" />
                      </button>
                    }
                  >
                    {folded.map((link) => {
                      const Icon = moreIcons[link.area]
                      return (
                        <MenuLink
                          key={link.area}
                          testId={`area-${link.area}`}
                          icon={<Icon className="size-4" />}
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
                      )
                    })}
                  </Menu>
                )
              })}
              <StripArrows />
            </nav>
            {/* The standings' views are its phases, named on the screen itself (`PhaseNav`). */}
            {!deep &&
            currentTab &&
            currentTab.tab !== 'standings' &&
            currentTab.links.length > 1 ? (
              <nav
                aria-label={intl.formatMessage({ id: currentTab.label })}
                className="scroll-strip flex gap-4 overflow-x-auto px-4 md:-mb-2 @2xl/hub:px-8"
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
                    <ViewIcon area={link.area} />
                    <FormattedMessage id={link.label} />
                  </Link>
                ))}
              </nav>
            ) : null}
          </div>
        </header>
      </div>
      <main
        data-hub-main=""
        className={cn(
          'pb-nav flex w-full flex-col gap-4 px-4 pt-4 @2xl/hub:px-8 md:pb-10',
          fill && 'md:min-h-0 md:flex-1 md:overflow-y-auto md:pb-3',
        )}
      >
        {children}
      </main>
      {fill ? null : <ScrollTop />}
      {deep ? null : (
        <HubBar
          label={intl.formatMessage({ id: 'championship.areas' })}
          items={barItems}
          leave={
            inGroup && competition.groupId !== undefined
              ? {
                  label: intl.formatMessage({ id: 'championship.group.back' }),
                  icon: <CornerUpLeft aria-hidden="true" className={hubIconClass} />,
                  link: { to: '/app/grupo/$groupId', params: { groupId: competition.groupId } },
                }
              : undefined
          }
        />
      )}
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
