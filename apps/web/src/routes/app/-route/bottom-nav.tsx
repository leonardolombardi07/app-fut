import { fullName, initials, shortNameOf, type GroupId, type PlayerId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, useLocation, useRouter, type LinkProps } from '@tanstack/react-router'
import { ChevronsUpDown, Ellipsis, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { lazy, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { LogoMark } from '@/components/icons/logo-mark'
import { Avatar } from '@/components/ui/avatar'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { usePlayer } from '@/lib/data'
import { useIdlePrefetch } from '@/lib/prefetch'
import { Brand } from '../-shared/brand'
import { GroupMark } from '../-shared/group-mark'
import { DiscoverIcon } from '../-shared/destination-icons'
import { groupAreas, type GroupAreaId } from '../-shared/group-areas'
import {
  GroupSwitcherSheet,
  GroupsCard,
  RowIcon,
  sheetCardClass,
  sheetRowClass,
} from '../-shared/group-switcher'
import { BarGlyph, BarPill, barItemClass, barToneClass } from '../-shared/hub-bar'
import { useMyGroups } from '../-shared/my-groups'
import { RecentSkeleton } from '../-shared/recent/recent-skeleton'
import { NavDebt } from './nav-debt'
import { NavPreview } from './nav-preview'
import { OverviewMenu } from './overview-menu'
import { useRail } from './use-rail'
import { PlayerAvatar } from '../-shared/player-avatar'
import { UserSwitcher } from '../-shared/user-switcher'

/* Outside the first script. */
const SessionsMenu = lazy(() =>
  import('./recent-menu').then((module) => ({ default: module.SessionsMenu })),
)
const CompetitionsMenu = lazy(() =>
  import('./recent-menu').then((module) => ({ default: module.CompetitionsMenu })),
)
const LedgerMenu = lazy(() =>
  import('./ledger-menu').then((module) => ({ default: module.LedgerMenu })),
)
const StatsMenu = lazy(() =>
  import('./stats-menu').then((module) => ({ default: module.StatsMenu })),
)
const AboutMenu = lazy(() =>
  import('./about-menu').then((module) => ({ default: module.AboutMenu })),
)

/** `rail` items are in the bar's "Mais" on phones. */
type Place = 'both' | 'rail' | 'bar'

type Item = {
  /** Also the test id. */
  id: string
  label: string
  glyph: ReactNode
  link: Pick<LinkProps, 'to' | 'params'>
  place: Place
  exact?: boolean
  /** Screens nested under this item that live at their own path, such as Voce's profile. */
  nested?: readonly string[]
  /** For the phone's "Mais" to tell whether it holds the screen open now. */
  path?: string
  /** May cancel the link. */
  onClick?: (event: { preventDefault: () => void }) => void
  /** Left out while the screen is already inside `path`: it would only repeat the page. */
  preview?: {
    path: string
    /** Left out only on `path` itself, not below it: the group's home is above every area. */
    exact?: boolean
    /** Kept inside `path` too: the card leads to the area's other views. */
    inside?: boolean
    content: () => ReactNode
    wide?: boolean
    fallback?: ReactNode
  }
  /** In a row of the phone's "Mais", where a face has more room than an icon. */
  rowGlyph?: ReactNode
  badge?: (place: 'corner' | 'end') => ReactNode
}

const placeClass: Record<Place, string> = {
  both: 'flex',
  rail: 'hidden md:flex',
  bar: 'flex md:hidden',
}

function isWithin(pathname: string, preview: { path: string; exact?: boolean }): boolean {
  return preview.exact === true
    ? pathname === preview.path || pathname === `${preview.path}/`
    : pathname.startsWith(preview.path)
}

/** Tailwind's `md`: the rail from here up. */
const railQuery = '(min-width: 48rem)'

const iconClass = 'size-6 shrink-0 md:size-5'
const tileClass = 'size-6 rounded-md text-xs'

/**
 * Two blocks, each named for whose it is: the group's, led by the group itself
 * (also where someone in several groups switches), and the person's.
 */
export function BottomNav({
  viewerId,
  groupId,
}: {
  viewerId: PlayerId
  /** The group the screen is showing, or the one last opened. */
  groupId: GroupId | undefined
}) {
  const intl = useIntl()
  const rail = useRail()
  const pathname = useLocation({ select: (location) => location.pathname })
  const player = usePlayer(viewerId)
  const mine = useMyGroups(viewerId)
  const [switching, setSwitching] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const group = mine.find((each) => each.group.id === groupId)?.group
  const mineInitials = player ? initials(fullName(player)) : ''
  const toggleLabel = intl.formatMessage({ id: rail.open ? 'nav.rail.close' : 'nav.rail.open' })
  const switchLabel = intl.formatMessage({ id: 'groups.switch.label' })

  /* With a group, a phone's bar is the group's and the person's block is in its "Mais". */
  const personal: Place = group === undefined ? 'both' : 'rail'

  function text(id: MessageKey) {
    return intl.formatMessage({ id })
  }

  const you: Item = {
    id: 'nav-you',
    label: text('nav.you'),
    glyph: player ? (
      <PlayerAvatar player={player} size="sm" className={tileClass} zoomable={false} />
    ) : (
      <Avatar initials="" size="sm" className={tileClass} />
    ),
    rowGlyph: player ? <PlayerAvatar player={player} zoomable={false} /> : undefined,
    link: { to: '/app/voce' },
    place: personal,
    nested: ['/app/perfil'],
    path: '/app/voce',
  }
  const own: Item[] = [
    you,
    {
      id: 'nav-discover',
      label: text('nav.discover'),
      glyph: <DiscoverIcon aria-hidden="true" className={iconClass} />,
      link: { to: '/app/descobrir' },
      place: personal,
      path: '/app/descobrir',
    },
  ]

  function areasOf(shown: NonNullable<typeof group>): Item[] {
    const params = { groupId: shown.id }
    const home = `/app/grupo/${shown.id}`
    /* What only the sidebar adds to each area of the shared list. */
    const extras: Record<GroupAreaId, Omit<Item, 'id' | 'label' | 'glyph' | 'link'>> = {
      overview: {
        place: 'rail',
        exact: true,
        preview: { path: home, exact: true, content: () => <OverviewMenu groupId={shown.id} /> },
      },
      sessions: {
        place: 'both',
        preview: {
          path: `${home}/peladas`,
          content: () => <SessionsMenu groupId={shown.id} />,
          wide: true,
          fallback: <RecentSkeleton density="menu" />,
        },
      },
      competitions: {
        place: 'rail',
        path: `${home}/campeonatos`,
        preview: {
          path: `${home}/campeonatos`,
          content: () => <CompetitionsMenu groupId={shown.id} />,
          wide: true,
          fallback: <RecentSkeleton density="menu" />,
        },
      },
      ledger: {
        place: 'both',
        preview: {
          path: `${home}/caixa`,
          content: () => <LedgerMenu groupId={shown.id} viewerId={viewerId} />,
        },
        badge: (place) => (
          <NavDebt groupId={shown.id} viewerId={viewerId} place={place} railOpen={rail.open} />
        ),
      },
      roster: {
        place: 'both',
        preview: {
          path: `${home}/jogadores`,
          /* Its tabs are a jump to another view, so the card stays on the screen itself. */
          inside: true,
          content: () => <StatsMenu groupId={shown.id} viewerId={viewerId} />,
        },
      },
      about: {
        place: 'rail',
        path: `${home}/sobre`,
        preview: {
          path: `${home}/sobre`,
          inside: true,
          content: () => <AboutMenu groupId={shown.id} />,
        },
      },
    }
    return [
      {
        /* The short name: a fifth of a phone fits ten letters. */
        id: 'nav-group',
        label: shortNameOf(shown),
        /* Inside the bar's link: tapping it is the link, not a zoom. */
        glyph: <GroupMark group={shown} size="sm" className={tileClass} zoomable={false} />,
        link: { to: '/app/grupo/$groupId', params },
        place: 'bar',
        exact: true,
        /* Already home: a second tap on the group is asking for another one, or a new one. */
        onClick(event) {
          if (pathname === home || pathname === `${home}/`) {
            event.preventDefault()
            setSwitching(true)
          }
        },
      },
      ...groupAreas.map((area) => ({
        id: `nav-${area.id}`,
        label: text(area.label),
        glyph: <area.icon aria-hidden="true" className={iconClass} />,
        link: { to: area.to, params },
        ...extras[area.id],
      })),
    ]
  }

  const openClass = cn(barToneClass(true), 'md:bg-surface-muted md:text-text')

  function renderItem(item: Item, className?: string) {
    const inside = item.nested?.some((path) => pathname.startsWith(path)) ?? false
    const preview =
      item.preview !== undefined &&
      (item.preview.inside === true || !isWithin(pathname, item.preview))
        ? item.preview
        : undefined
    /* An open rail has room for the touch-only chevron; a closed one is held instead. */
    const expand = rail.open && preview !== undefined
    const link = (
      <Link
        key={item.id}
        {...item.link}
        activeOptions={{ exact: item.exact ?? false, includeSearch: false }}
        activeProps={{ className: openClass }}
        inactiveProps={{ className: inside ? openClass : barToneClass(false) }}
        data-testid={item.id}
        className={cn(
          barItemClass,
          'md:min-h-11 md:flex-none md:px-0 md:hover:bg-surface-muted',
          rail.open && 'md:flex-row md:justify-start md:gap-3 md:px-3 md:text-sm',
          placeClass[item.place],
          expand && 'pointer-coarse:md:pr-11',
          /* A finger holds it to open its card: no callout or selection on the way. */
          preview !== undefined && 'pointer-coarse:md:drag-source',
          className,
        )}
        {...(item.onClick === undefined ? {} : { onClick: item.onClick })}
      >
        {({ isActive }) => (
          <>
            <BarPill active={isActive || inside} className="md:hidden" />
            <span className="relative inline-flex">
              {item.glyph}
              {item.badge?.('corner')}
            </span>
            <span className={cn('max-w-full truncate', !rail.open && 'md:sr-only')}>
              {item.label}
            </span>
            {item.badge?.('end')}
          </>
        )}
      </Link>
    )
    /* The card is headed by the item's name, so on a closed rail it stands in for the tooltip. */
    if (preview !== undefined) {
      return (
        <NavPreview
          key={item.id}
          title={item.label}
          content={preview.content}
          wide={preview.wide ?? false}
          fallback={preview.fallback}
          expand={
            expand
              ? intl.formatMessage({ id: 'nav.preview.open' }, { area: item.label })
              : undefined
          }
        >
          {link}
        </NavPreview>
      )
    }
    return rail.open ? (
      link
    ) : (
      <Tooltip key={item.id} label={item.label} side="right">
        {link}
      </Tooltip>
    )
  }

  function opens(item: Item): boolean {
    return [item.path, ...(item.nested ?? [])].some(
      (path) => path !== undefined && (pathname === path || pathname.startsWith(`${path}/`)),
    )
  }

  /*
   * As a hub's bar does (`HubBar`). The tab wears the name and icon of the
   * screen open now when it holds it, so the place is never lost.
   */
  function renderMore(shown: NonNullable<typeof group>) {
    /* The overview is the group's own tab in the bar. */
    const screens = areasOf(shown).filter(
      (item) => item.place === 'rail' && item.id !== 'nav-overview',
    )
    const current = [...screens, ...own].find(opens)
    const moreLabel = text('common.more')
    function close() {
      setMoreOpen(false)
    }
    function rows(items: readonly Item[], label: string, testId: string) {
      return (
        <ul className={sheetCardClass} aria-label={label} data-testid={testId}>
          {items.map((item) => (
            <li key={item.id}>
              <Link
                {...item.link}
                aria-current={opens(item) ? 'page' : undefined}
                data-testid={`${item.id}-more`}
                onClick={close}
                className={cn(sheetRowClass, opens(item) && 'bg-surface-muted')}
              >
                {item.rowGlyph ?? <RowIcon>{item.glyph}</RowIcon>}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.badge?.('end')}
              </Link>
            </li>
          ))}
        </ul>
      )
    }
    return (
      <>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-current={current === undefined ? undefined : 'true'}
          data-testid="nav-more"
          onClick={() => {
            setMoreOpen(true)
          }}
          className={cn(barItemClass, 'md:hidden', barToneClass(current !== undefined))}
        >
          <BarPill active={current !== undefined} />
          <BarGlyph
            icon={current?.glyph ?? <Ellipsis aria-hidden="true" className={iconClass} />}
            badge={undefined}
            end
          />
          <span className="max-w-full truncate">{current?.label ?? moreLabel}</span>
          {current === undefined ? null : <span className="sr-only">{moreLabel}</span>}
        </button>
        <WhileOpen open={moreOpen}>
          <Sheet
            open={moreOpen}
            onOpenChange={setMoreOpen}
            title={moreLabel}
            labels={{ close: text('common.close') }}
            testId="nav-more-sheet"
          >
            <div className="flex flex-col gap-4">
              <GroupsCard groups={mine} currentId={shown.id} onPick={close} />
              {rows(screens, shown.name, 'nav-more-group')}
              {rows(own, text('nav.allGroups'), 'nav-more-own')}
            </div>
          </Sheet>
        </WhileOpen>
      </>
    )
  }

  /* For someone in one group too: the sheet is also the way to a new one. */
  function renderGroupHead(shown: NonNullable<typeof group>) {
    const headClass = cn(
      'mb-1 hidden min-h-12 items-center gap-3 rounded-xl border border-border text-left md:flex',
      rail.open ? 'px-2' : 'justify-center',
    )
    const name = (
      <span
        className={cn('min-w-0 flex-1 truncate text-sm font-semibold', !rail.open && 'sr-only')}
      >
        {shown.name}
      </span>
    )
    /* Inside the switcher button: pressing it switches groups. */
    const mark = <GroupMark group={shown} size="sm" zoomable={false} />
    return (
      <Tooltip label={switchLabel} side="right">
        <button
          type="button"
          aria-haspopup="dialog"
          data-testid="nav-group-switch"
          onClick={() => {
            setSwitching(true)
          }}
          className={cn(headClass, 'hover:bg-surface-muted')}
        >
          {mark}
          {name}
          {rail.open ? (
            <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
          ) : null}
          <span className="sr-only">{switchLabel}</span>
        </button>
      </Tooltip>
    )
  }

  /*
   * The brand heads the rail. Open, the collapse control sits beside it; closed,
   * the mark alone is the way to open the rail, and shows the open icon on hover
   * and focus so the press is not a surprise.
   */
  function renderHeader() {
    const toggleClass =
      'flex size-11 shrink-0 items-center justify-center rounded-xl text-text-muted hover:bg-surface-muted hover:text-text'
    if (!rail.open) {
      return (
        <Tooltip label={toggleLabel} side="right">
          <button
            type="button"
            aria-expanded={false}
            aria-label={toggleLabel}
            data-testid="nav-rail-toggle"
            onClick={rail.toggle}
            className={cn(toggleClass, 'group/rail mb-2 hidden self-center text-text md:flex')}
          >
            <LogoMark className="size-7 shrink-0 group-hover/rail:hidden group-focus-visible/rail:hidden" />
            <PanelLeftOpen
              aria-hidden="true"
              className="hidden size-5 shrink-0 group-hover/rail:block group-focus-visible/rail:block"
            />
          </button>
        </Tooltip>
      )
    }
    return (
      <div className="mb-2 hidden min-h-11 items-center gap-2 pl-3 md:flex">
        <Brand className="min-w-0 flex-1" />
        {/* Icon only: the tooltip and the accessible name say what it does. */}
        <Tooltip label={toggleLabel} side="right">
          <button
            type="button"
            aria-expanded={true}
            aria-label={toggleLabel}
            data-testid="nav-rail-toggle"
            onClick={rail.toggle}
            className={toggleClass}
          >
            <PanelLeftClose aria-hidden="true" className="size-5 shrink-0" />
          </button>
        </Tooltip>
      </div>
    )
  }

  /* The next press is most likely one of these. */
  const router = useRouter()
  useIdlePrefetch(`${groupId ?? ''}:${viewerId}`, () => {
    const shown = window.matchMedia(railQuery).matches ? 'rail' : 'bar'
    const items = group === undefined ? own : [...areasOf(group), ...own]
    return items
      .filter((item) => item.place === 'both' || item.place === shown)
      .map((item) => () => router.preloadRoute(item.link))
  })

  return (
    <nav
      aria-label={intl.formatMessage({ id: 'nav.label' })}
      data-rail={rail.open ? 'open' : 'closed'}
      /* A hub's own bar takes its place on a phone (styles.css, `data-hub-bar`). */
      data-app-bar=""
      className={cn(
        'pb-bar fixed inset-x-0 bottom-0 z-30 flex w-full border-t border-border bg-surface px-2',
        'md:sticky md:inset-auto md:top-0 md:h-dvh md:shrink-0 md:flex-col md:gap-1 md:overflow-y-auto md:border-t-0 md:border-r md:pt-4 md:pb-4',
        rail.open ? 'md:w-56 md:px-3' : 'md:w-18 md:px-2',
      )}
    >
      {renderHeader()}
      {group === undefined ? null : (
        <>
          {renderGroupHead(group)}
          {areasOf(group).map((item) => renderItem(item))}
          <p
            className={cn(
              'mt-auto hidden border-t border-border pt-3 text-xs font-semibold tracking-wide text-text-muted uppercase md:block',
              rail.open ? 'px-3 pb-1' : 'pb-0',
            )}
          >
            <span className={cn(!rail.open && 'sr-only')}>
              <FormattedMessage id="nav.allGroups" />
            </span>
          </p>
        </>
      )}
      {/* On phones the row is not a box, so Voce stays one of the bar's tabs. */}
      <div
        className={cn('contents md:flex md:gap-1', rail.open ? 'md:items-center' : 'md:flex-col')}
      >
        {renderItem(you, 'md:flex-1')}
        <UserSwitcher look="icon" className={cn('hidden md:flex', !rail.open && 'self-center')} />
      </div>
      {own.slice(1).map((item) => renderItem(item))}
      {group === undefined ? null : renderMore(group)}
      <GroupSwitcherSheet
        viewerId={viewerId}
        currentId={group?.id}
        initials={mineInitials}
        open={switching}
        onOpenChange={setSwitching}
      />
    </nav>
  )
}
