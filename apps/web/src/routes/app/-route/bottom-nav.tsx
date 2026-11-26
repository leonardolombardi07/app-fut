import { type GroupId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, type LinkProps } from '@tanstack/react-router'
import {
  ChartColumn,
  CircleDollarSign,
  Compass,
  Home,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Trophy,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useIntl } from 'react-intl'
import { SlideTackle } from '@/components/icons/slide-tackle'
import { SoccerBall } from '@/components/icons/soccer-ball'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useRail } from './use-rail'

/**
 * Where an item shows: `both` in the phone's bar and on the rail, `rail` only on
 * the rail (on phones it is under More), `bar` only in the phone's bar.
 */
type Place = 'both' | 'rail' | 'bar'

type Item = {
  label: MessageKey
  icon: LucideIcon
  testId: string
  link: Pick<LinkProps, 'to' | 'params'>
  place: Place
  /** Match only the exact path, for the home tab. */
  exact?: boolean
}

/** The rail's two blocks: the areas people move between, and the person's own corner at the foot. */
type Sections = { main: Item[]; foot: Item[]; more: Item }

const placeClass: Record<Place, string> = {
  both: 'flex',
  rail: 'hidden md:flex',
  bar: 'flex md:hidden',
}

function sectionsFor(groupId: GroupId | undefined): Sections {
  const home: Item = {
    label: 'nav.home',
    icon: Home,
    testId: 'nav-home',
    link: { to: '/app' },
    place: 'both',
    exact: true,
  }
  const discover: Item = {
    label: 'nav.discover',
    icon: Compass,
    testId: 'nav-discover',
    link: { to: '/app/descobrir' },
    place: 'rail',
  }
  const profile: Item = {
    label: 'nav.profile',
    icon: User,
    testId: 'nav-profile',
    link: { to: '/app/perfil' },
    place: 'rail',
  }
  const config: Item = {
    label: 'nav.config',
    icon: Settings,
    testId: 'nav-config',
    link: { to: '/app/configuracoes' },
    place: 'rail',
  }
  const more: Item = {
    label: 'nav.more',
    icon: Menu,
    testId: 'nav-more',
    link: { to: '/app/mais' },
    place: 'bar',
  }
  if (groupId === undefined) {
    return { main: [home, discover], foot: [profile, config], more }
  }
  const params = { groupId }
  const group: Item = {
    label: 'nav.group',
    icon: Users,
    testId: 'nav-group',
    link: { to: '/app/grupo/$groupId', params },
    place: 'rail',
    /* Only the group page itself: its areas have items of their own. */
    exact: true,
  }
  return {
    main: [
      home,
      {
        label: 'nav.sessions',
        icon: SoccerBall,
        testId: 'nav-sessions',
        link: { to: '/app/grupo/$groupId/peladas', params },
        place: 'both',
      },
      {
        label: 'nav.competitions',
        icon: Trophy,
        testId: 'nav-competitions',
        link: { to: '/app/grupo/$groupId/campeonatos', params },
        place: 'rail',
      },
      {
        label: 'nav.ledger',
        icon: CircleDollarSign,
        testId: 'nav-ledger',
        link: { to: '/app/grupo/$groupId/caixa', params },
        place: 'both',
      },
      {
        label: 'nav.roster',
        icon: SlideTackle,
        testId: 'nav-roster',
        link: { to: '/app/grupo/$groupId/elenco', params },
        place: 'both',
      },
      {
        label: 'nav.stats',
        icon: ChartColumn,
        testId: 'nav-stats',
        link: { to: '/app/grupo/$groupId/estatisticas', params },
        place: 'rail',
      },
      group,
      discover,
    ],
    foot: [profile, config],
    more,
  }
}

/**
 * Navigation between the top-level areas of the current group: a thumb-zone bar
 * at the bottom on phones, and a side rail from tablets up that opens to show
 * labels or closes to icons, as each person prefers on each device.
 */
export function BottomNav({ groupId }: { groupId: GroupId | undefined }) {
  const intl = useIntl()
  const rail = useRail()
  const toggleLabel = intl.formatMessage({ id: rail.open ? 'nav.rail.close' : 'nav.rail.open' })
  const { main, foot, more } = sectionsFor(groupId)

  function renderItem(item: Item, className?: string) {
    const label = intl.formatMessage({ id: item.label })
    const link = (
      <Link
        key={item.label}
        {...item.link}
        activeOptions={{ exact: item.exact ?? false, includeSearch: false }}
        activeProps={{ className: 'text-text md:bg-surface-muted' }}
        inactiveProps={{ className: 'text-text-muted' }}
        data-testid={item.testId}
        className={cn(
          'min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-center text-xs font-semibold',
          'md:min-h-11 md:flex-none md:hover:bg-surface-muted',
          rail.open && 'md:flex-row md:justify-start md:gap-3 md:px-3 md:text-sm',
          placeClass[item.place],
          className,
        )}
      >
        <item.icon aria-hidden="true" className="size-6 shrink-0 md:size-5" />
        {/* Closed, the name is still there for screen readers, and in a tooltip. */}
        <span className={cn(!rail.open && 'md:sr-only')}>{label}</span>
      </Link>
    )
    return rail.open ? (
      link
    ) : (
      <Tooltip key={item.label} label={label} side="right">
        {link}
      </Tooltip>
    )
  }

  return (
    <nav
      aria-label={intl.formatMessage({ id: 'nav.label' })}
      data-rail={rail.open ? 'open' : 'closed'}
      className={cn(
        'pb-safe fixed inset-x-0 bottom-0 z-30 flex w-full border-t border-border bg-surface px-2 pt-1',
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
      {main.map((item) => renderItem(item))}
      {/* The first of the foot pushes the whole block to the bottom of the rail. */}
      {foot.map((item, index) => renderItem(item, index === 0 ? 'md:mt-auto' : undefined))}
      {renderItem(more)}
    </nav>
  )
}
