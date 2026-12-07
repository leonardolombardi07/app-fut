/*
 * The one icon of each place a person can go, read by every way in to it: the
 * bottom bars, the rail and its cards, "Mais", the group home's tiles. A place
 * drawn with two icons reads as two places (C15.3). Named exports, not a
 * record, so a surface pulls in only the icons it draws: the shell is in every
 * page's first script.
 */

/** The group's home, its "Resumo". */
export { LayoutDashboard as OverviewIcon } from 'lucide-react'

/** The group's peladas. */
export { SoccerBall as SessionsIcon } from '@/components/icons/soccer-ball'

/** The group's championships. */
export { Trophy as CompetitionsIcon } from 'lucide-react'

/** The group's caixa. */
export { CircleDollarSign as LedgerIcon } from 'lucide-react'

/** The group's people and their numbers ("Jogadores"). */
export { SlideTackle as PlayersIcon } from '@/components/icons/slide-tackle'

/** The group's ability cards. */
export { Layers as AbilitiesIcon } from 'lucide-react'

/** What the group is: its places, days and rules. */
export { Info as AboutIcon } from 'lucide-react'

/** Open spots and people to fill a pelada, across groups. */
export { Compass as DiscoverIcon } from 'lucide-react'

/** A new group. */
export { CirclePlus as NewGroupIcon } from 'lucide-react'

/*
 * The Jogadores screen's views (`players/tab-items.tsx`), the same in the
 * group, a pelada and a championship (C16.19). Undecided (wave 15): "Numeros"
 * shares LayoutDashboard with the group's "Resumo", and "Rankings" shares
 * Trophy with the championships, so the group home's tiles show Trophy twice.
 */

/** Jogadores, "Elenco": the people themselves, as Jogadores is. */
export { SlideTackle as RosterIcon } from '@/components/icons/slide-tackle'

/** Jogadores, "Numeros". */
export { LayoutDashboard as StatsOverviewIcon } from 'lucide-react'

/** Jogadores, "Voce": the person's own numbers. */
export { UserRound as StatsMeIcon } from 'lucide-react'

/** Jogadores, "Destaques". */
export { Sparkles as StatsHighlightsIcon } from 'lucide-react'

/** Jogadores, "Rankings". */
export { Trophy as StatsRankingsIcon } from 'lucide-react'

/** Jogadores, "Tabela". */
export { Table2 as StatsTableIcon } from 'lucide-react'

/** The ties the group declared between its people: Jogadores' "Afinidade". */
export { HeartHandshake as AffinityIcon } from 'lucide-react'

/*
 * A team's page (`team-page/team-page.tsx`), the same for a pelada's team and
 * a championship's (C16.20). Its "Comparar jogadores" wears the comparison's
 * icon (`CompareIcon`). "Entrosamento" is how much they played together, from
 * the history, not the ties declared on "Afinidade": an icon of its own.
 */

/** A team, "Escalacao": the lineup on the pitch. */
export { Shirt as LineupIcon } from 'lucide-react'

/** A team, "Lado a lado": its numbers beside another team's. */
export { Columns2 as SideBySideIcon } from 'lucide-react'

/** A team, "Entrosamento": who has played with whom. */
export { Handshake as ChemistryIcon } from 'lucide-react'

/** A team, "Atributos": its strengths. */
export { Activity as StrengthsIcon } from 'lucide-react'

/** A team, "Partidas": its games of the day or of the championship. */
export { ListOrdered as MatchesIcon } from 'lucide-react'

/** A team, "Ajustes": its name, colours and details. */
export { Settings2 as TeamSettingsIcon } from 'lucide-react'

/** The overall of each one, of all time, on a page of its own. */
export { ListOrdered as OverallIcon } from 'lucide-react'

/** Comparing two players, and the duel view. */
export { CompareIcon } from './compare-icon'
