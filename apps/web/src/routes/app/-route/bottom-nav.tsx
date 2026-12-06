import { fullName, initials, shortNameOf, type GroupId, type PlayerId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, useLocation, useRouter, type LinkProps } from '@tanstack/react-router'
import {
  ArrowLeftRight,
  ChevronsUpDown,
  CircleDollarSign,
  Compass,
  Ellipsis,
  Info,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Trophy,
} from 'lucide-react'
import { lazy, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { SlideTackle } from '@/components/icons/slide-tackle'
import { SoccerBall } from '@/components/icons/soccer-ball'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { usePlayer } from '@/lib/data'
import { useIdlePrefetch } from '@/lib/prefetch'
import { Brand } from '../-shared/brand'
import { GroupMark } from '../-shared/group-mark'
import { GroupSwitcherSheet } from '../-shared/group-switcher'
import { BarGlyph, BarPill, barItemClass } from '../-shared/hub-bar'
import { useMyGroups } from '../-shared/my-groups'
import { RecentSkeleton } from '../-shared/recent/recent-skeleton'
import { NavDebt } from './nav-debt'
import { NavPreview } from './nav-preview'
import { OverviewMenu } from './overview-menu'
import { StatsMenu } from './stats-menu'
import { useRail } from './use-rail'
import { PlayerAvatar } from '../-shared/player-avatar'
import { UserSwitcher } from '../-shared/user-switcher'

/* The cards that read the group's data load on their first open, outside the first script. */
const SessionsMenu = lazy(() =>
  import('./recent-menu').then((module) => ({ default: module.SessionsMenu })),
)
const CompetitionsMenu = lazy(() =>
  import('./recent-menu').then((module) => ({ default: module.CompetitionsMenu })),
)
const LedgerMenu = lazy(() =>
  import('./ledger-menu').then((module) => ({ default: module.LedgerMenu })),
)
const AboutMenu = lazy(() =>
  import('./about-menu').then((module) => ({ default: module.AboutMenu })),
)

/**
 * Where an item shows: `both` in the phone's bar and on the rail, `rail` only on
 * the rail (on phones it is in the bar's "Mais"), `bar` only in the phone's bar.
 */
type Place = 'both' | 'rail' | 'bar'

type Item = {
  /** Unique among the items; also the test id. */
  id: string
  label: string
  /** An icon, or the group's mark or the person's avatar, at the icon's size. */
  glyph: ReactNode
  link: Pick<LinkProps, 'to' | 'params'>
  place: Place
  /** Match only the exact path, for the group's home. */
  exact?: boolean
  /** Screens nested under this item that live at their own path, such as Você's profile. */
  nested?: readonly string[]
  /** Where the item leads, for the phone's "Mais" to tell whether it holds the screen open now. */
  path?: string
  /** Runs before the link is followed; may cancel it. */
  onClick?: (event: { preventDefault: () => void }) => void
  /**
   * A card shown on the rail while the pointer rests on the item. Left out
   * while the screen is already inside `path`: it would only repeat the page.
   */
  preview?: {
    path: string
    /** Left out only on `path` itself, not below it: the group's home is above every area. */
    exact?: boolean
    content: () => ReactNode
    wide?: boolean
    /** While the card's code arrives, when its content has a shape worth holding. */
    fallback?: ReactNode
  }
  /** Something the person must act on, drawn on the icon's corner and at the end of an open row. */
  badge?: (place: 'corner' | 'end') => ReactNode
}

const placeClass: Record<Place, string> = {
  both: 'flex',
  rail: 'hidden md:flex',
  bar: 'flex md:hidden',
}

/** Whether the screen is already where a card would lead, so the card would only repeat it. */
function isWithin(pathname: string, preview: { path: string; exact?: boolean }): boolean {
  return preview.exact === true
    ? pathname === preview.path || pathname === `${preview.path}/`
    : pathname.startsWith(preview.path)
}

/** From here up the navigation is the rail (Tailwind's `md`), below it the bar. */
const railQuery = '(min-width: 48rem)'

const iconClass = 'size-6 shrink-0 md:size-5'
/* A mark or an avatar in the bar and on the rail: the size of an icon there. */
const tileClass = 'size-6 rounded-md text-xs'

/**
 * Navigation in two blocks, each named for whose it is. The group's: its home
 * and its areas, led by the group itself, which is also where someone in
 * several groups switches. The person's: Você, and what is not one group's.
 * A thumb-zone bar at the bottom on phones (the group, three of its areas,
 * and "Mais" with the rest, Você among them); a side rail from tablets up that opens to show labels or closes to
 * icons, as each person prefers on each device.
 */
export function BottomNav({
  viewerId,
  groupId,
}: {
  viewerId: PlayerId
  /** The group the screen is showing, or the one last opened; none for someone in no group. */
  groupId: GroupId | undefined
}) {
  const intl = useIntl()
  const rail = useRail()
  const { pathname } = useLocation()
  const player = usePlayer(viewerId)
  const mine = useMyGroups(viewerId)
  const [switching, setSwitching] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const group = mine.find((each) => each.group.id === groupId)?.group
  const several = mine.length > 1
  const mineInitials = player ? initials(fullName(player)) : ''
  const toggleLabel = intl.formatMessage({ id: rail.open ? 'nav.rail.close' : 'nav.rail.open' })
  const switchLabel = intl.formatMessage({ id: 'groups.switch.label' })

  /*
   * With no group the person's block is the whole navigation, so it is all in
   * the bar. With one, a phone's bar is the group's (C14.6) and the person's
   * block is in its "Mais".
   */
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
      glyph: <Compass aria-hidden="true" className={iconClass} />,
      link: { to: '/app/descobrir' },
      place: personal,
      path: '/app/descobrir',
    },
  ]

  function areasOf(shown: NonNullable<typeof group>): Item[] {
    const params = { groupId: shown.id }
    const home = `/app/grupo/${shown.id}`
    return [
      {
        /*
         * The bar names the place for its owner: the group's mark and name are
         * its home tab. Its short name, as a fifth of a phone fits ten letters.
         */
        id: 'nav-group',
        label: shortNameOf(shown),
        glyph: <GroupMark group={shown} size="sm" className={tileClass} />,
        link: { to: '/app/grupo/$groupId', params },
        place: 'bar',
        exact: true,
        /* Already home: a second tap on the group is asking for another one. */
        onClick(event) {
          if (several && (pathname === home || pathname === `${home}/`)) {
            event.preventDefault()
            setSwitching(true)
          }
        },
      },
      {
        id: 'nav-overview',
        label: text('nav.overview'),
        glyph: <LayoutDashboard aria-hidden="true" className={iconClass} />,
        link: { to: '/app/grupo/$groupId', params },
        place: 'rail',
        exact: true,
        preview: { path: home, exact: true, content: () => <OverviewMenu groupId={shown.id} /> },
      },
      {
        id: 'nav-sessions',
        label: text('nav.sessions'),
        glyph: <SoccerBall aria-hidden="true" className={iconClass} />,
        link: { to: '/app/grupo/$groupId/peladas', params },
        place: 'both',
        preview: {
          path: `${home}/peladas`,
          content: () => <SessionsMenu groupId={shown.id} />,
          wide: true,
          fallback: <RecentSkeleton density="menu" />,
        },
      },
      {
        id: 'nav-competitions',
        label: text('nav.competitions'),
        glyph: <Trophy aria-hidden="true" className={iconClass} />,
        link: { to: '/app/grupo/$groupId/campeonatos', params },
        place: 'rail',
        path: `${home}/campeonatos`,
        preview: {
          path: `${home}/campeonatos`,
          content: () => <CompetitionsMenu groupId={shown.id} />,
          wide: true,
          fallback: <RecentSkeleton density="menu" />,
        },
      },
      {
        id: 'nav-ledger',
        label: text('nav.ledger'),
        glyph: <CircleDollarSign aria-hidden="true" className={iconClass} />,
        link: { to: '/app/grupo/$groupId/caixa', params },
        place: 'both',
        preview: {
          path: `${home}/caixa`,
          content: () => <LedgerMenu groupId={shown.id} viewerId={viewerId} />,
        },
        badge: (place) => (
          <NavDebt groupId={shown.id} viewerId={viewerId} place={place} railOpen={rail.open} />
        ),
      },
      {
        /* The people and their numbers, one place (architecture.md, "Jogadores"). */
        id: 'nav-roster',
        label: text('nav.roster'),
        glyph: <SlideTackle aria-hidden="true" className={iconClass} />,
        link: { to: '/app/grupo/$groupId/jogadores', params },
        place: 'both',
        preview: {
          path: `${home}/jogadores`,
          content: () => <StatsMenu groupId={shown.id} />,
        },
      },
      {
        id: 'nav-about',
        label: text('nav.about'),
        glyph: <Info aria-hidden="true" className={iconClass} />,
        link: { to: '/app/grupo/$groupId/sobre', params },
        place: 'rail',
        path: `${home}/sobre`,
        preview: {
          path: `${home}/sobre`,
          content: () => <AboutMenu groupId={shown.id} />,
        },
      },
    ]
  }

  function renderItem(item: Item, className?: string) {
    const inside = item.nested?.some((path) => pathname.startsWith(path)) ?? false
    const link = (
      <Link
        key={item.id}
        {...item.link}
        activeOptions={{ exact: item.exact ?? false, includeSearch: false }}
        activeProps={{ className: 'text-text md:bg-surface-muted' }}
        inactiveProps={{ className: inside ? 'text-text md:bg-surface-muted' : 'text-text-muted' }}
        data-testid={item.id}
        className={cn(
          'min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center text-xs leading-tight font-semibold',
          'md:min-h-11 md:flex-none md:px-0 md:hover:bg-surface-muted',
          rail.open && 'md:flex-row md:justify-start md:gap-3 md:px-3 md:text-sm',
          placeClass[item.place],
          className,
        )}
        {...(item.onClick === undefined ? {} : { onClick: item.onClick })}
      >
        {({ isActive }) => (
          <>
            {/* On a phone the open tab's icon sits on a filled pill; the rail marks the whole row. */}
            <span
              className={cn(
                'relative inline-flex',
                (isActive || inside) && 'max-md:text-on-action',
              )}
            >
              <BarPill active={isActive || inside} className="md:hidden" />
              <span className="relative inline-flex">{item.glyph}</span>
              {item.badge?.('corner')}
            </span>
            {/* Closed, the name is still there for screen readers, and in a tooltip. */}
            <span className={cn('max-w-full truncate', !rail.open && 'md:sr-only')}>
              {item.label}
            </span>
            {item.badge?.('end')}
          </>
        )}
      </Link>
    )
    const preview =
      item.preview !== undefined && !isWithin(pathname, item.preview) ? item.preview : undefined
    /* The card is headed by the item's name, so on a closed rail it stands in for the tooltip. */
    if (preview !== undefined) {
      return (
        <NavPreview
          key={item.id}
          title={item.label}
          content={preview.content}
          wide={preview.wide ?? false}
          fallback={preview.fallback}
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

  /** Whether the screen open now is one the item leads to. */
  function opens(item: Item): boolean {
    return [item.path, ...(item.nested ?? [])].some(
      (path) => path !== undefined && (pathname === path || pathname.startsWith(`${path}/`)),
    )
  }

  /*
   * A phone's bar with a group ends in "Mais" (C14.6), as a hub's bar does
   * (`HubBar`): the group's areas the bar has no room for, under a line the
   * person's own block, and in the sheet's foot the way to another group. It
   * wears the name and icon of the screen open now when it holds it, so the
   * place is never lost. From tablets up the rail shows all of it.
   */
  function renderMore(shown: NonNullable<typeof group>) {
    const sections = [
      /* The overview is the group's own tab in the bar. */
      areasOf(shown).filter((item) => item.place === 'rail' && item.id !== 'nav-overview'),
      own,
    ]
    const current = sections.flat().find(opens)
    const moreLabel = text('common.more')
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
          className={cn(
            barItemClass,
            'md:hidden',
            current === undefined ? 'text-text-muted' : 'text-text',
          )}
        >
          <BarGlyph
            icon={current?.glyph ?? <Ellipsis aria-hidden="true" className={iconClass} />}
            badge={undefined}
            active={current !== undefined}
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
            footer={
              <Button
                variant="secondary"
                fullWidth
                data-testid="nav-more-switch"
                onClick={() => {
                  setMoreOpen(false)
                  setSwitching(true)
                }}
              >
                <ArrowLeftRight aria-hidden="true" className="size-4" />
                {switchLabel}
              </Button>
            }
          >
            <ul className="flex flex-col px-3">
              {sections.map((items, index) =>
                items.map((item, at) => (
                  <li
                    key={item.id}
                    className={cn(index > 0 && at === 0 && 'mt-1 border-t border-border pt-1')}
                  >
                    <Link
                      {...item.link}
                      aria-current={opens(item) ? 'page' : undefined}
                      data-testid={`${item.id}-more`}
                      onClick={() => {
                        setMoreOpen(false)
                      }}
                      className={cn(
                        'flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold hover:bg-surface-muted',
                        opens(item) && 'bg-surface-muted',
                      )}
                    >
                      {item.glyph}
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    </Link>
                  </li>
                )),
              )}
            </ul>
          </Sheet>
        </WhileOpen>
      </>
    )
  }

  /* The rail's head: whose areas these are. For someone in several groups, the switcher. */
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
    const mark = <GroupMark group={shown} size="sm" />
    if (!several) {
      return (
        <div className={headClass} data-testid="nav-group-head">
          {mark}
          {name}
        </div>
      )
    }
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
   * The brand signs off the rail, under the person's block, and leads back to
   * where the app opens. With no group there is no label above to take the
   * free space, so the brand does, and still sits at the foot.
   */
  function renderBrand() {
    const link = (
      <Link
        to="/app"
        data-testid="nav-brand"
        className={cn(
          'flex min-h-11 items-center rounded-xl hover:bg-surface-muted',
          rail.open ? 'px-3' : 'justify-center',
        )}
      >
        <Brand nameHidden={!rail.open} />
      </Link>
    )
    return (
      <div className={cn('mt-4 hidden md:block', group === undefined && 'md:mt-auto')}>
        {rail.open ? (
          link
        ) : (
          <Tooltip label={text('app.name')} side="right">
            {link}
          </Tooltip>
        )}
      </div>
    )
  }

  /*
   * The next press is most likely one of these: once the screen is drawn,
   * their code is fetched in idle moments, those this width shows first.
   */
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
        /* Sized like a native tab bar: one 3rem row and the device's inset, no margin on top of it. */
        'pb-bar fixed inset-x-0 bottom-0 z-30 flex w-full border-t border-border bg-surface px-2',
        'md:sticky md:inset-auto md:top-0 md:h-dvh md:shrink-0 md:flex-col md:gap-1 md:overflow-y-auto md:border-t-0 md:border-r md:pt-4 md:pb-4',
        rail.open ? 'md:w-56 md:px-3' : 'md:w-18 md:px-2',
      )}
    >
      {/* At the top, where the rail starts; phones have no rail to fold. */}
      <Tooltip label={toggleLabel} side="right">
        <button
          type="button"
          aria-expanded={rail.open}
          data-testid="nav-rail-toggle"
          onClick={rail.toggle}
          className={cn(
            'mb-2 hidden min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-text-muted hover:bg-surface-muted hover:text-text md:flex',
            !rail.open && 'justify-center px-0',
          )}
        >
          {rail.open ? (
            <PanelLeftClose aria-hidden="true" className="size-5 shrink-0" />
          ) : (
            <PanelLeftOpen aria-hidden="true" className="size-5 shrink-0" />
          )}
          <span className={cn(!rail.open && 'sr-only')}>{toggleLabel}</span>
        </button>
      </Tooltip>
      {group === undefined ? null : (
        <>
          {renderGroupHead(group)}
          {areasOf(group).map((item) => renderItem(item))}
          {/* What follows is the person's, whatever the group: a name when there is room, a rule when not. */}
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
      {/*
        Você, and beside it on the rail the prototype's way to be someone else
        (phones find it on Você's screen). Below it when the rail is closed.
        On phones the row is not a box, so Você stays one of the bar's tabs.
      */}
      <div
        className={cn('contents md:flex md:gap-1', rail.open ? 'md:items-center' : 'md:flex-col')}
      >
        {renderItem(you, 'md:flex-1')}
        <UserSwitcher look="icon" className={cn('hidden md:flex', !rail.open && 'self-center')} />
      </div>
      {own.slice(1).map((item) => renderItem(item))}
      {group === undefined ? null : renderMore(group)}
      {renderBrand()}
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
