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
import { affinityTab } from './affinity/screen'
import { type PlayersTab } from './search'

/**
 * The views of Jogadores, one row of tabs, the same in the group, a pelada
 * and a championship (C16.19): its people (list or table), then their
 * numbers (overview or table, one tab), then, for who may see ties
 * (`ties.view`), the affinity. The roster, the numbers and the affinity are
 * drawn by three components (`Roster`, `Numbers`, `AffinityScreen`) that show
 * the same row, so moving between them reads as one screen. Every icon is the
 * app's one for that view (`destination-icons.ts`).
 */
export function tabItems(intl: IntlShape, seesTies: boolean): readonly TabItem<PlayersTab>[] {
  return [
    {
      value: 'elenco',
      label: intl.formatMessage({ id: 'roster.view' }),
      icon: <RosterIcon className="size-4" />,
      testId: 'stats-tab-roster',
    },
    {
      value: 'geral',
      label: intl.formatMessage({ id: 'stats.tab.numbers' }),
      icon: <StatsOverviewIcon className="size-4" />,
      testId: 'stats-tab-overview',
    },
    {
      value: 'voce',
      label: intl.formatMessage({ id: 'stats.tab.me' }),
      icon: <StatsMeIcon className="size-4" />,
      testId: 'stats-tab-me',
    },
    {
      value: 'duelo',
      label: intl.formatMessage({ id: 'stats.tab.duel' }),
      icon: <CompareIcon className="size-4" />,
      testId: 'stats-tab-duel',
    },
    {
      value: 'destaques',
      label: intl.formatMessage({ id: 'stats.tab.highlights' }),
      icon: <StatsHighlightsIcon className="size-4" />,
      testId: 'stats-tab-highlights',
    },
    {
      value: 'rankings',
      label: intl.formatMessage({ id: 'stats.tab.rankings' }),
      icon: <StatsRankingsIcon className="size-4" />,
      testId: 'stats-tab-rankings',
    },
    ...(seesTies
      ? [
          {
            value: 'afinidade' as const,
            label: intl.formatMessage({ id: 'affinity.open' }),
            icon: <AffinityIcon className="size-4" />,
            testId: 'stats-tab-affinity',
            preload: affinityTab.preload,
          },
        ]
      : []),
  ]
}

/** The tab an address names: the numbers' old table tab is the numbers' tab now, on its table. */
export function tabOf(aba: PlayersTab | undefined): PlayersTab {
  return aba === 'tabela' ? 'geral' : (aba ?? 'elenco')
}
