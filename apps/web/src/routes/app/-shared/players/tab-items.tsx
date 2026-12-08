import { type MessageKey } from '@repo/i18n'
import { type ComponentType } from 'react'
import { type IntlShape } from 'react-intl'
import { type TabItem } from '@/components/ui/tabs'
import {
  AffinityIcon,
  CompareIcon,
  RosterIcon,
  StatsHighlightsIcon,
  StatsMeIcon,
  StatsOverviewIcon,
  StatsRankingsIcon,
} from '../destination-icons'
import { type PlayersTab } from './search'

/** Every tab the Jogadores screen has, as `tabItems` and any link to them list it. */
export type PlayersTabEntry = {
  value: Exclude<PlayersTab, 'tabela'>
  label: MessageKey
  icon: ComponentType<{ className?: string }>
  testId: string
  /** Only for who sees the ties between players (`ties.view`). */
  ties?: true
}

/**
 * The one order of the Jogadores tabs: the screen's tabs, and the group home's
 * and the sidebar's links to them, derive from it. Nothing here loads a view.
 */
export const playersTabs: readonly PlayersTabEntry[] = [
  { value: 'elenco', label: 'stats.tab.attributes', icon: RosterIcon, testId: 'stats-tab-roster' },
  {
    value: 'geral',
    label: 'stats.tab.collective',
    icon: StatsOverviewIcon,
    testId: 'stats-tab-overview',
  },
  { value: 'voce', label: 'stats.tab.me', icon: StatsMeIcon, testId: 'stats-tab-me' },
  { value: 'duelo', label: 'stats.tab.duel', icon: CompareIcon, testId: 'stats-tab-duel' },
  {
    value: 'destaques',
    label: 'stats.tab.highlights',
    icon: StatsHighlightsIcon,
    testId: 'stats-tab-highlights',
  },
  {
    value: 'rankings',
    label: 'stats.tab.rankings',
    icon: StatsRankingsIcon,
    testId: 'stats-tab-rankings',
  },
  {
    value: 'afinidade',
    label: 'affinity.open',
    icon: AffinityIcon,
    testId: 'stats-tab-affinity',
    ties: true,
  },
]

/** One row for `Roster`, `Numbers` and `AffinityScreen`, so the three read as one screen. */
export function tabItems(
  intl: IntlShape,
  seesTies: boolean,
  preload: Partial<Record<PlayersTab, () => void>> = {},
): readonly TabItem<PlayersTab>[] {
  return playersTabs
    .filter((entry) => seesTies || entry.ties !== true)
    .map((entry) => {
      const warm = preload[entry.value]
      return {
        value: entry.value,
        label: intl.formatMessage({ id: entry.label }),
        icon: <entry.icon className="size-4" />,
        testId: entry.testId,
        ...(warm === undefined ? {} : { preload: warm }),
      }
    })
}

/** `tabela` is an old address: it opens the rankings (on their table, `viewOf`). */
export function tabOf(aba: PlayersTab | undefined): PlayersTab {
  return aba === 'tabela' ? 'rankings' : (aba ?? 'elenco')
}
