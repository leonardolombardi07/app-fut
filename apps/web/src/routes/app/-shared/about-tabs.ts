import { type MessageKey } from '@repo/i18n'
import {
  CalendarDays,
  KeyRound,
  Palette,
  RefreshCw,
  Tag,
  UserCog,
  type LucideIcon,
} from 'lucide-react'
import { AboutIcon, LedgerIcon } from './destination-icons'
import { GroupTab } from './group-tabs'

/*
 * The parts of a group, as its Sobre shows them in tabs. One list for every
 * way in to them (the Sobre's tabs, the sidebar, the create-group steps), so
 * each part has one name and one icon everywhere. The labels live in the
 * shell's message area (`nav-cards.ts`), so the sidebar can name them cheaply.
 */

export type AboutTab = { id: GroupTab; label: MessageKey; icon: LucideIcon }

export const aboutTabById = {
  /* The Sobre's own landing: drawn with the Sobre's icon. */
  geral: { id: 'geral', label: 'about.tab.overview', icon: AboutIcon },
  dias: { id: 'dias', label: 'about.tab.days', icon: CalendarDays },
  rodizio: { id: 'rodizio', label: 'about.tab.rotation', icon: RefreshCw },
  organizadores: { id: 'organizadores', label: 'about.tab.organizers', icon: UserCog },
  valores: { id: 'valores', label: 'about.tab.fees', icon: Tag },
  visual: { id: 'visual', label: 'about.tab.look', icon: Palette },
  autorizacoes: { id: 'autorizacoes', label: 'about.tab.access', icon: KeyRound },
  /* The caixa's own icon: the tab is the way in to it. */
  caixa: { id: 'caixa', label: 'about.tab.ledger', icon: LedgerIcon },
} as const satisfies { [Id in GroupTab]: AboutTab & { id: Id } }

/** In the order the tabs show. */
export const aboutTabs: readonly AboutTab[] = GroupTab.options.map((id) => aboutTabById[id])
