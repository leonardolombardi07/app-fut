import { type GroupId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import {
  AboutIcon,
  AbilitiesIcon,
  CompareIcon,
  CompetitionsIcon,
  LedgerIcon,
  OverallIcon,
  PlayersIcon,
  SessionsIcon,
  StatsHighlightsIcon,
  StatsMeIcon,
  StatsOverviewIcon,
  StatsRankingsIcon,
  StatsTableIcon,
} from '../../../-shared/destination-icons'
import { homeSections } from '../../../-shared/home-sections'
import { Section } from '../../../-shared/screen'

/*
 * The group's places, each with a way in from its home: the statistics' views
 * in a section of their own, then the rest of the group. On a phone the rail
 * is gone, so these are how its places are found; each tile is a whole
 * target. The grid counts columns by the room its section gets, not the
 * window's: two on a phone, more beside the person's corner or on a wide one.
 */

const iconClass = 'size-5 shrink-0 text-text-muted'

const tileClass =
  'flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-surface px-3 py-2 text-sm font-semibold hover:border-text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

type Tile = {
  id: string
  label: MessageKey
  icon: ReactNode
  /** The tile's own link, typed by its route: its look and content come from `Tiles`. */
  link: (groupId: GroupId, className: string, content: ReactNode) => ReactNode
}

function Tiles({ groupId, tiles }: { groupId: GroupId; tiles: readonly Tile[] }) {
  return (
    <div className="@container">
      <ul className="grid grid-cols-2 gap-2 @lg:grid-cols-3 @3xl:grid-cols-4">
        {tiles.map((tile) => (
          <li key={tile.id} data-testid={`home-place-${tile.id}`}>
            {tile.link(
              groupId,
              tileClass,
              <>
                {tile.icon}
                <span className="min-w-0 flex-1">
                  <FormattedMessage id={tile.label} />
                </span>
              </>,
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

const statsTiles: readonly Tile[] = [
  {
    id: 'overview',
    label: 'home.stats.overview',
    icon: <StatsOverviewIcon aria-hidden="true" className={iconClass} />,
    link: (groupId, className, content) => (
      <Link
        to="/app/grupo/$groupId/jogadores"
        params={{ groupId }}
        search={{ aba: 'geral' }}
        className={className}
      >
        {content}
      </Link>
    ),
  },
  {
    id: 'me',
    label: 'home.stats.me',
    icon: <StatsMeIcon aria-hidden="true" className={iconClass} />,
    link: (groupId, className, content) => (
      <Link
        to="/app/grupo/$groupId/jogadores"
        params={{ groupId }}
        search={{ aba: 'voce' }}
        className={className}
      >
        {content}
      </Link>
    ),
  },
  {
    id: 'rankings',
    label: 'home.stats.rankings',
    icon: <StatsRankingsIcon aria-hidden="true" className={iconClass} />,
    link: (groupId, className, content) => (
      <Link
        to="/app/grupo/$groupId/jogadores"
        params={{ groupId }}
        search={{ aba: 'rankings' }}
        className={className}
      >
        {content}
      </Link>
    ),
  },
  {
    id: 'overall',
    label: 'home.stats.overall',
    icon: <OverallIcon aria-hidden="true" className={iconClass} />,
    link: (groupId, className, content) => (
      <Link to="/app/grupo/$groupId/ranking" params={{ groupId }} className={className}>
        {content}
      </Link>
    ),
  },
  {
    id: 'highlights',
    label: 'home.stats.highlights',
    icon: <StatsHighlightsIcon aria-hidden="true" className={iconClass} />,
    link: (groupId, className, content) => (
      <Link
        to="/app/grupo/$groupId/jogadores"
        params={{ groupId }}
        search={{ aba: 'destaques' }}
        className={className}
      >
        {content}
      </Link>
    ),
  },
  {
    id: 'table',
    label: 'home.stats.table',
    icon: <StatsTableIcon aria-hidden="true" className={iconClass} />,
    link: (groupId, className, content) => (
      <Link
        to="/app/grupo/$groupId/jogadores"
        params={{ groupId }}
        search={{ aba: 'tabela' }}
        className={className}
      >
        {content}
      </Link>
    ),
  },
  {
    id: 'compare',
    label: 'home.stats.compare',
    icon: <CompareIcon className={iconClass} />,
    link: (groupId, className, content) => (
      <Link to="/app/grupo/$groupId/comparar" params={{ groupId }} className={className}>
        {content}
      </Link>
    ),
  },
]

/** The statistics' views, one press each: what a phone otherwise finds only through the Jogadores tab. */
export function StatsSection({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  return (
    <Section
      id={homeSections.stats}
      title={intl.formatMessage({ id: 'home.stats.title' })}
      help={intl.formatMessage({ id: 'home.stats.help' })}
    >
      <Tiles groupId={groupId} tiles={statsTiles} />
    </Section>
  )
}

const ledgerTile: Tile = {
  id: 'ledger',
  label: 'home.places.ledger',
  icon: <LedgerIcon aria-hidden="true" className={iconClass} />,
  link: (groupId, className, content) => (
    <Link to="/app/grupo/$groupId/caixa" params={{ groupId }} className={className}>
      {content}
    </Link>
  ),
}

const placeTiles: readonly Tile[] = [
  {
    id: 'players',
    label: 'home.places.players',
    icon: <PlayersIcon aria-hidden="true" className={iconClass} />,
    link: (groupId, className, content) => (
      <Link to="/app/grupo/$groupId/jogadores" params={{ groupId }} className={className}>
        {content}
      </Link>
    ),
  },
  {
    id: 'sessions',
    label: 'home.places.sessions',
    icon: <SessionsIcon aria-hidden="true" className={iconClass} />,
    link: (groupId, className, content) => (
      <Link to="/app/grupo/$groupId/peladas" params={{ groupId }} className={className}>
        {content}
      </Link>
    ),
  },
  {
    id: 'competitions',
    label: 'home.places.competitions',
    icon: <CompetitionsIcon aria-hidden="true" className={iconClass} />,
    link: (groupId, className, content) => (
      <Link to="/app/grupo/$groupId/campeonatos" params={{ groupId }} className={className}>
        {content}
      </Link>
    ),
  },
  {
    id: 'deck',
    label: 'home.places.deck',
    icon: <AbilitiesIcon aria-hidden="true" className={iconClass} />,
    link: (groupId, className, content) => (
      <Link to="/app/grupo/$groupId/habilidades" params={{ groupId }} className={className}>
        {content}
      </Link>
    ),
  },
  {
    id: 'about',
    label: 'home.places.about',
    icon: <AboutIcon aria-hidden="true" className={iconClass} />,
    link: (groupId, className, content) => (
      <Link to="/app/grupo/$groupId/sobre" params={{ groupId }} className={className}>
        {content}
      </Link>
    ),
  },
]

/** The rest of the group's places; the Caixa only for whoever sees some of it. */
export function PlacesSection({ groupId, ledger }: { groupId: GroupId; ledger: boolean }) {
  const intl = useIntl()
  const tiles = ledger
    ? [...placeTiles.slice(0, 3), ledgerTile, ...placeTiles.slice(3)]
    : placeTiles
  return (
    <Section id={homeSections.places} title={intl.formatMessage({ id: 'home.places.title' })}>
      <Tiles groupId={groupId} tiles={tiles} />
    </Section>
  )
}
