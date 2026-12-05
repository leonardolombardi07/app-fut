import { type GroupId, type PlayerId, type TeamId } from '@repo/domain'
import { type NewPlayer } from '../player-add/column-add'
import { type CandidateGroup } from '../player-add/player-search'

/**
 * Who a column's "Adicionar jogador" offers, and what picking someone does,
 * for the Quadro's columns and the Campo's pitches alike. The board alone
 * knows only who is waiting; a session also knows who else could come.
 * `column` is a team, or `null` for the people waiting.
 */
export type BoardAdding = {
  /** Built only once the box opens: it may read the whole group. */
  groups: (column: TeamId | null) => readonly CandidateGroup[]
  /** Whether there is anyone to offer at all: cheap, asked on every render. */
  has: (column: TeamId | null) => boolean
  pick: (playerId: PlayerId, column: TeamId | null) => void
  /**
   * Someone new: the group's own "Adicionar jogador" sheet, as on Jogadores,
   * then into the column. Absent where nobody new can join.
   */
  create?: BoardCreate | undefined
}

export type BoardCreate = {
  groupId: GroupId
  /** Whether the group's adding is undone on its own: not when a step follows that is not. */
  undoable: boolean
  /** Someone the sheet just added to the group, into the column. */
  place: (playerId: PlayerId, column: TeamId | null) => void
}

/** Whether a column's foot shows: someone to offer, or someone new to bring. */
export function addingOffers(adding: BoardAdding | undefined, column: TeamId | null): boolean {
  if (adding === undefined) return false
  return adding.create !== undefined || adding.has(column)
}

/** A column's "Novo jogador", for `ColumnAdd`. */
export function newPlayerIn(adding: BoardAdding, column: TeamId | null): NewPlayer | undefined {
  const { create } = adding
  if (create === undefined) return undefined
  return {
    groupId: create.groupId,
    undoable: create.undoable,
    onAdded(playerId) {
      create.place(playerId, column)
    },
  }
}
