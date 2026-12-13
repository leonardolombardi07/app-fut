import {
  type Action,
  type GroupId,
  type Membership,
  type Player,
  type PlayerId,
  type ReviewAbout,
  type Standing,
  type SubjectKey,
} from '@repo/domain'
import { type ReactNode } from 'react'
import { type GroupInsights } from '@/lib/data'
import { type GroupLook } from '../group-mark'
import { type PlayersAddress } from './search'

/*
 * Jogadores is one screen in three scopes: a scope changes who is in it, what
 * is counted and the frame, never the layout.
 */

export type PlayersScope = 'group' | 'session' | 'competition'

/**
 * For the group's people only. Someone from outside (a pelada's guest, an
 * open championship's player) has none, and sees names and numbers.
 */
export type PlayersMember = {
  groupId: GroupId
  /**
   * How the group's people stand, read once by the screen: the served form
   * (`useGroupForm`), or the insights where a screen still reads them.
   */
  insights: Pick<GroupInsights, 'records' | 'ratings' | 'overallChanges' | 'attributeDiffs'>
  standing: Exclude<Standing, 'outsider'>
  can: (action: Action) => boolean
  memberships: readonly Membership[]
  review: { groupId: GroupId; about?: ReviewAbout; mayReview: (playerId: PlayerId) => boolean }
}

export type PlayersPerson = { player: Player; membership: Membership | undefined }

/** For someone from outside: a team of a championship, a section of the group. */
export type PeopleSection = { key: string; title: string; people: readonly PlayersPerson[] }

export type PlayersPlace = {
  scope: PlayersScope
  /** The subjects whose players the place shows: its group's core, the day or the championship. */
  subjects: readonly SubjectKey[]
  /** None for an open championship. */
  group: GroupLook | undefined
  /** Who shared cards say they are from: the group, else the championship. */
  ownerName: string
  /** For a shared card's link. */
  path: string
  member: PlayersMember | undefined
  /** A pelada's guest and someone from outside a championship get none. */
  memberships: readonly Membership[]
  people: readonly PlayersPerson[]
  sections?: readonly PeopleSection[] | undefined
  /** The whole group when left out. */
  tiesAmong?: ReadonlySet<PlayerId> | undefined
  noPeople?: ReactNode
  /** Who comes to the pelada. */
  affinityFirst?: readonly PlayerId[] | undefined
}

export type PlayersRouting = {
  search: PlayersAddress
  /** Every key given is written, `undefined` clears it; the others are kept. */
  onSearch: (next: Partial<PlayersAddress>) => void
}

/** Never a layout of its own. */
export type PlayersExtras = {
  rankingsLead?: ReactNode
  rankingsTail?: ReactNode
}
