import { type MessageKey } from '@repo/i18n'
import { type ComponentType } from 'react'
import {
  AboutIcon,
  CompetitionsIcon,
  LedgerIcon,
  OverviewIcon,
  PlayersIcon,
  SessionsIcon,
} from './destination-icons'

/*
 * The group's areas in the sidebar's order. The sidebar and the group home's
 * "No grupo" both list them from here, so the two never disagree. It is in
 * every page's first script (the shell reads it): only icons, route ids and
 * message ids of the shell's own areas (`common.ts`, `nav-cards.ts`).
 */

export type GroupAreaId = 'overview' | 'sessions' | 'competitions' | 'ledger' | 'roster' | 'about'

export type GroupArea = {
  id: GroupAreaId
  label: MessageKey
  icon: ComponentType<{ className?: string }>
  to:
    | '/app/grupo/$groupId'
    | '/app/grupo/$groupId/peladas'
    | '/app/grupo/$groupId/campeonatos'
    | '/app/grupo/$groupId/caixa'
    | '/app/grupo/$groupId/jogadores'
    | '/app/grupo/$groupId/sobre'
}

export const groupAreas: readonly GroupArea[] = [
  { id: 'overview', label: 'nav.overview', icon: OverviewIcon, to: '/app/grupo/$groupId' },
  { id: 'sessions', label: 'nav.sessions', icon: SessionsIcon, to: '/app/grupo/$groupId/peladas' },
  {
    id: 'competitions',
    label: 'nav.competitions',
    icon: CompetitionsIcon,
    to: '/app/grupo/$groupId/campeonatos',
  },
  { id: 'ledger', label: 'nav.ledger', icon: LedgerIcon, to: '/app/grupo/$groupId/caixa' },
  { id: 'roster', label: 'nav.roster', icon: PlayersIcon, to: '/app/grupo/$groupId/jogadores' },
  { id: 'about', label: 'nav.about', icon: AboutIcon, to: '/app/grupo/$groupId/sobre' },
]
