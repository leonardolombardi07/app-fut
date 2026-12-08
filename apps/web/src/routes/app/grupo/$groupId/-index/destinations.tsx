import { type GroupId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { type ComponentType, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { AbilitiesIcon } from '../../../-shared/destination-icons'
import { groupAreas } from '../../../-shared/group-areas'
import { homeSections } from '../../../-shared/home-sections'
import { playersTabs } from '../../../-shared/players/tab-items'
import { Section } from '../../../-shared/screen'

/*
 * On a phone the rail is gone, so these tiles are how the group's places are
 * found. Both lists come from where the rail and the Jogadores tabs take
 * theirs, so the order and the names agree everywhere. The grid counts
 * columns by the room its section gets, not the window's.
 */

const iconClass = 'size-5 shrink-0 text-text-muted'

const tileClass =
  'flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-surface px-3 py-2 text-sm font-semibold hover:border-text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

type Tile = {
  id: string
  label: MessageKey
  icon: ComponentType<{ className?: string }>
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
                <tile.icon aria-hidden="true" className={iconClass} />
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

/** One tile per Jogadores tab, in the tabs' order; Afinidades only for who sees the ties. */
const playersTiles: readonly (Tile & { ties?: true })[] = playersTabs.map((tab) => ({
  id: tab.value,
  label: tab.label,
  icon: tab.icon,
  ...(tab.ties === true ? { ties: true as const } : {}),
  link: (groupId, className, content) => (
    <Link
      to="/app/grupo/$groupId/jogadores"
      params={{ groupId }}
      search={tab.value === 'elenco' ? {} : { aba: tab.value }}
      data-testid={`home-players-${tab.value}`}
      className={className}
    >
      {content}
    </Link>
  ),
}))

/** What a phone otherwise finds only through the Jogadores tab. */
export function PlayersSection({ groupId, seesTies }: { groupId: GroupId; seesTies: boolean }) {
  const intl = useIntl()
  return (
    <Section
      id={homeSections.stats}
      title={intl.formatMessage({ id: 'home.stats.title' })}
      help={intl.formatMessage({ id: 'home.stats.help' })}
    >
      <Tiles
        groupId={groupId}
        tiles={playersTiles.filter((tile) => seesTies || tile.ties !== true)}
      />
    </Section>
  )
}

/** The sidebar's areas but the home itself, then the deck, which the sidebar has no room for. */
const placeTiles: readonly Tile[] = [
  ...groupAreas
    .filter((area) => area.id !== 'overview')
    .map((area): Tile => ({
      id: area.id,
      label: area.label,
      icon: area.icon,
      link: (groupId, className, content) => (
        <Link to={area.to} params={{ groupId }} className={className}>
          {content}
        </Link>
      ),
    })),
  {
    id: 'deck',
    label: 'home.places.deck',
    icon: AbilitiesIcon,
    link: (groupId, className, content) => (
      <Link to="/app/grupo/$groupId/habilidades" params={{ groupId }} className={className}>
        {content}
      </Link>
    ),
  },
]

/** Every role sees every place, as in the sidebar; a role only takes actions away inside. */
export function PlacesSection({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  return (
    <Section id={homeSections.places} title={intl.formatMessage({ id: 'home.places.title' })}>
      <Tiles groupId={groupId} tiles={placeTiles} />
    </Section>
  )
}
