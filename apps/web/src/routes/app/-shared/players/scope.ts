import {
  type Action,
  type GroupId,
  type Membership,
  type Player,
  type PlayerId,
  type ReviewAbout,
  type Standing,
} from '@repo/domain'
import { type ReactNode } from 'react'
import { type GroupInsights } from '@/lib/data'
import { type GroupLook } from '../group-mark'
import { type PlayersAddress } from './search'

/*
 * Jogadores is one screen in three scopes (C16.19): the group's people and
 * their numbers, one pelada's, one championship's. The tabs, the views and
 * the components are the same; a scope changes who is in them, what is
 * counted and the frame around them, never the layout.
 */

/** Where the screen stands: the group's own page, or inside a pelada's or a championship's hub. */
export type PlayersScope = 'group' | 'session' | 'competition'

/**
 * What the group lets the viewer see of its own, for its people only: the
 * attributes, the ties, a player's panel. Someone from outside (a pelada's
 * guest, an open championship's player) has none, and sees names and numbers.
 */
export type PlayersMember = {
  groupId: GroupId
  /** The screen's one read of the group's insights. */
  insights: GroupInsights
  standing: Exclude<Standing, 'outsider'>
  can: (action: Action) => boolean
  /** The group's people, so the numbers' table tells members from outsiders. */
  memberships: readonly Membership[]
  /** Who the viewer may review from the table, and about what (a pelada, a championship). */
  review: { groupId: GroupId; about?: ReviewAbout; mayReview: (playerId: PlayerId) => boolean }
}

/** One person of the scope, with their membership where they are one of the group's. */
export type PlayersPerson = { player: Player; membership: Membership | undefined }

/** A block of the Elenco list for someone from outside: a team of a championship, a section of the group. */
export type PeopleSection = { key: string; title: string; people: readonly PlayersPerson[] }

export type PlayersPlace = {
  scope: PlayersScope
  /** The group's mark for the frame; none for an open championship. */
  group: GroupLook | undefined
  /** Who shared cards say they are from: the group, else the championship. */
  ownerName: string
  /** The address of this screen, for a shared card's link: `/app/.../jogadores`. */
  path: string
  member: PlayersMember | undefined
  /**
   * The group's people, for the numbers' table to tell members from guests:
   * the group's page shows them to anyone; a pelada's guest and someone from
   * outside a championship get none.
   */
  memberships: readonly Membership[]
  /** The people of the scope: the group's, who comes to the pelada, who plays the championship. */
  people: readonly PlayersPerson[]
  /** How someone from outside reads them: in blocks (by team), else one list. */
  sections?: readonly PeopleSection[] | undefined
  /** Whose ties the Afinidade tab shows: the scope's people; the whole group when left out. */
  tiesAmong?: ReadonlySet<PlayerId> | undefined
  /** What Elenco says when the scope has nobody yet (a pelada nobody answered, a championship without teams). */
  noPeople?: ReactNode
  /** Who goes first in a player's affinity: who comes to the pelada. */
  affinityFirst?: readonly PlayerId[] | undefined
}

/** How a scope's route keeps the address: what the screen reads, and a merge of what it changes. */
export type PlayersRouting = {
  search: PlayersAddress
  /** Every key given is written, `undefined` clears it; the others are kept. */
  onSearch: (next: Partial<PlayersAddress>) => void
}

/** Scope-specific content inside the shared tabs (C16.19): never a layout of its own. */
export type PlayersExtras = {
  /** Above the rankings: a championship's scorers. */
  rankingsLead?: ReactNode
  /** After the rankings: a championship's discipline. */
  rankingsTail?: ReactNode
}
