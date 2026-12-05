import { type GroupId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, type LinkProps } from '@tanstack/react-router'
import {
  ChartColumn,
  CircleDollarSign,
  Compass,
  Hand,
  Info,
  Layers,
  ListOrdered,
  Trophy,
} from 'lucide-react'
import { type ComponentType } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { SlideTackle } from '@/components/icons/slide-tackle'
import { SoccerBall } from '@/components/icons/soccer-ball'
import { CompareIcon } from '../../../-shared/compare-icon'
import { Section } from '../../../-shared/screen'
import { homeSections } from '../../../-shared/home-sections'

type Area = {
  id: string
  title: MessageKey
  hint: MessageKey
  /** The navigation's own icon for the place; the app's bicycle kick for comparing. */
  icon: ComponentType<{ className?: string; 'aria-hidden'?: 'true' }>
  link: Pick<LinkProps, 'to' | 'params' | 'search'>
}

/**
 * Every area of the group from one place, with a line on what is there: the
 * home is also where someone new learns what the app holds. The same areas
 * and icons as the navigation (`bottom-nav.tsx`), the statistics menu and the
 * person's own screen, so a place looks the same wherever it is met.
 */
export function Explore({
  groupId,
  seesLedger,
  keeper,
}: {
  groupId: GroupId
  /** Guests and outsiders have no caixa to open. */
  seesLedger: boolean
  /** Goalkeepers get their agenda of offers and bookings. */
  keeper: boolean
}) {
  const intl = useIntl()
  const params = { groupId }
  const areas: Area[] = [
    {
      id: 'sessions',
      title: 'nav.sessions',
      hint: 'home.explore.sessions',
      icon: SoccerBall,
      link: { to: '/app/grupo/$groupId/peladas', params },
    },
    {
      id: 'competitions',
      title: 'nav.competitions',
      hint: 'home.explore.competitions',
      icon: Trophy,
      link: { to: '/app/grupo/$groupId/campeonatos', params },
    },
    {
      id: 'stats',
      title: 'nav.stats',
      hint: 'home.explore.stats',
      icon: ChartColumn,
      link: { to: '/app/grupo/$groupId/jogadores', params, search: { aba: 'geral' } },
    },
    ...(seesLedger
      ? [
          {
            id: 'ledger',
            title: 'nav.ledger',
            hint: 'home.explore.ledger',
            icon: CircleDollarSign,
            link: { to: '/app/grupo/$groupId/caixa', params },
          } satisfies Area,
        ]
      : []),
    {
      id: 'roster',
      title: 'nav.roster',
      hint: 'home.explore.roster',
      icon: SlideTackle,
      link: { to: '/app/grupo/$groupId/jogadores', params },
    },
    {
      id: 'abilities',
      title: 'home.explore.abilitiesTitle',
      hint: 'home.explore.abilities',
      icon: Layers,
      link: { to: '/app/grupo/$groupId/habilidades', params },
    },
    {
      id: 'ranking',
      title: 'home.explore.rankingTitle',
      hint: 'home.explore.ranking',
      icon: ListOrdered,
      link: { to: '/app/grupo/$groupId/ranking', params },
    },
    {
      id: 'compare',
      title: 'home.explore.compareTitle',
      hint: 'home.explore.compare',
      icon: CompareIcon,
      link: { to: '/app/grupo/$groupId/comparar', params },
    },
    {
      id: 'group',
      title: 'nav.about',
      hint: 'home.explore.group',
      icon: Info,
      link: { to: '/app/grupo/$groupId/sobre', params },
    },
    {
      id: 'discover',
      title: 'nav.discover',
      hint: 'home.explore.discover',
      icon: Compass,
      link: { to: '/app/descobrir' },
    },
    ...(keeper
      ? [
          {
            id: 'keeper',
            title: 'home.explore.keeperTitle',
            hint: 'home.explore.keeper',
            icon: Hand,
            link: { to: '/app/goleiro' },
          } satisfies Area,
        ]
      : []),
  ]
  return (
    <Section id={homeSections.explore} title={intl.formatMessage({ id: 'home.explore.title' })}>
      {/* Two per row on a phone, more as the room grows: whole tiles are the targets. */}
      <ul
        className="grid grid-cols-2 gap-2 @2xl:grid-cols-3 @5xl:grid-cols-5"
        data-testid="explore"
      >
        {areas.map((area) => {
          const Icon = area.icon
          return (
            <li key={area.id} className="flex">
              <Link
                {...area.link}
                data-testid={`explore-${area.id}`}
                className="flex min-h-24 flex-1 flex-col gap-2 rounded-2xl border border-border bg-surface p-3 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
              >
                <Icon aria-hidden="true" className="size-6 text-action" />
                <span className="font-semibold">
                  <FormattedMessage id={area.title} />
                </span>
                <span className="text-sm text-text-muted">
                  <FormattedMessage id={area.hint} />
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
