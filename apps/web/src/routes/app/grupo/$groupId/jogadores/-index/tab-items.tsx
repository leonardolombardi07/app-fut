import { LayoutDashboard, Sparkles, Table2, Trophy, UserRound } from 'lucide-react'
import { type IntlShape } from 'react-intl'
import { SlideTackle } from '@/components/icons/slide-tackle'
import { type TabItem } from '@/components/ui/tabs'
import { CompareIcon } from '../../../../-shared/compare-icon'
import { type PlayersTab } from './search'

/**
 * The views of the group's Jogadores, one row of tabs: its people, then
 * their numbers. The roster and the statistics are drawn by two components
 * (`Roster`, `Stats`) that show the same row, so moving between them reads as
 * one screen.
 */
export function tabItems(intl: IntlShape): readonly TabItem<PlayersTab>[] {
  return [
    {
      value: 'elenco',
      label: intl.formatMessage({ id: 'roster.view' }),
      icon: <SlideTackle className="size-4" />,
      testId: 'stats-tab-roster',
    },
    {
      value: 'geral',
      label: intl.formatMessage({ id: 'stats.tab.overview' }),
      icon: <LayoutDashboard className="size-4" />,
      testId: 'stats-tab-overview',
    },
    {
      value: 'voce',
      label: intl.formatMessage({ id: 'stats.tab.me' }),
      icon: <UserRound className="size-4" />,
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
      icon: <Sparkles className="size-4" />,
      testId: 'stats-tab-highlights',
    },
    {
      value: 'rankings',
      label: intl.formatMessage({ id: 'stats.tab.rankings' }),
      icon: <Trophy className="size-4" />,
      testId: 'stats-tab-rankings',
    },
    {
      value: 'tabela',
      label: intl.formatMessage({ id: 'stats.tab.table' }),
      icon: <Table2 className="size-4" />,
      testId: 'stats-tab-table',
    },
  ]
}
