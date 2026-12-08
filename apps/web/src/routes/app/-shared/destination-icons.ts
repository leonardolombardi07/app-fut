/*
 * The one icon of each place a person can go, read by every way in to it: a
 * place drawn with two icons reads as two places. Named exports, not a
 * record, so a surface pulls in only the icons it draws: the shell is in every
 * page's first script.
 */

/** "Resumo". */
export { LayoutDashboard as OverviewIcon } from 'lucide-react'

export { SoccerBall as SessionsIcon } from '@/components/icons/soccer-ball'

export { Trophy as CompetitionsIcon } from 'lucide-react'

/** The caixa. */
export { CircleDollarSign as LedgerIcon } from 'lucide-react'

/** "Jogadores". */
export { SlideTackle as PlayersIcon } from '@/components/icons/slide-tackle'

export { Layers as AbilitiesIcon } from 'lucide-react'

export { Info as AboutIcon } from 'lucide-react'

export { Compass as DiscoverIcon } from 'lucide-react'

export { CirclePlus as NewGroupIcon } from 'lucide-react'

/*
 * A championship's areas (`championship-hub.tsx`). "Jogos" is MatchesIcon and
 * "Tabela" StatsTableIcon, below: the same places a pelada and the stats name.
 */

/** "Chave". */
export { Network as BracketIcon } from 'lucide-react'

/** "Agenda". */
export { CalendarDays as ScheduleIcon } from 'lucide-react'

/** "Times". */
export { Shield as TeamsIcon } from 'lucide-react'

/** "Mídia". */
export { Images as MediaIcon } from 'lucide-react'

/** "Histórico". */
export { History as HistoryIcon } from 'lucide-react'

/** "Regras". */
export { ScrollText as RulesIcon } from 'lucide-react'

/** "Formato". */
export { Workflow as FormatIcon } from 'lucide-react'

/*
 * The Jogadores screen's views (`players/tab-items.tsx`). Open: "Numeros"
 * shares LayoutDashboard with the group's "Resumo", and "Rankings" shares
 * Trophy with the championships, so the group home's tiles show Trophy twice.
 */

/** "Elenco". */
export { SlideTackle as RosterIcon } from '@/components/icons/slide-tackle'

/** "Numeros". */
export { LayoutDashboard as StatsOverviewIcon } from 'lucide-react'

/** "Voce". */
export { UserRound as StatsMeIcon } from 'lucide-react'

/** "Destaques". */
export { Sparkles as StatsHighlightsIcon } from 'lucide-react'

export { Trophy as StatsRankingsIcon } from 'lucide-react'

/** "Tabela". */
export { Table2 as StatsTableIcon } from 'lucide-react'

/** "Afinidade". */
export { HeartHandshake as AffinityIcon } from 'lucide-react'

/*
 * A team's page (`team-page/team-page.tsx`). "Entrosamento" is how much they
 * played together, from the history, not the ties declared on "Afinidade": an
 * icon of its own.
 */

/** "Escalacao". */
export { Shirt as LineupIcon } from 'lucide-react'

/** "Lado a lado". */
export { Columns2 as SideBySideIcon } from 'lucide-react'

/** "Entrosamento". */
export { Handshake as ChemistryIcon } from 'lucide-react'

/** "Atributos". */
export { Activity as StrengthsIcon } from 'lucide-react'

/** "Partidas". */
export { ListOrdered as MatchesIcon } from 'lucide-react'

/** "Ajustes". */
export { Settings2 as TeamSettingsIcon } from 'lucide-react'

export { ListOrdered as OverallIcon } from 'lucide-react'

/** Comparing two players, and the duel view. */
export { CompareIcon } from './compare-icon'
