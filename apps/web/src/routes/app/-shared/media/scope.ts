import {
  isPlayEvent,
  timelineOf,
  type GroupId,
  type MatchEventId,
  type MatchId,
  type MediaContext,
  type PlayEvent,
  type PlayerId,
  type Standing,
} from '@repo/domain'
import { type LinkProps } from '@tanstack/react-router'
import { type IntlShape } from 'react-intl'
import { minuteText } from '@/lib/punctuation'

/*
 * What the media screens need to know of where they are: a pelada or a
 * championship. Each builds its scope from its own data, so the gallery, the
 * viewer and the upload sheet never read a session or a competition.
 */

/** A line of play a media item can point at, in words. */
export type LineChoice = {
  id: MatchEventId
  /** "Gol de Ana" */
  label: string
  /** "34'", when the minute is known. */
  minute: string | undefined
  type: PlayEvent['type']
}

/** A match a media item can be from. */
export type MatchChoice = {
  id: MatchId
  /** "Partida 3", "Rodada 2" */
  name: string
  /** "Azul 2 x 1 Verde": the teams and the score, or the teams alone before it is played. */
  summary: string
  /** Its lines of play, in order. */
  lines: readonly LineChoice[]
  /** Who was on the pitch, to name in a photo of it. */
  players: readonly PlayerId[]
  /** Its page, when it has one. */
  link: LinkProps | undefined
}

export type MediaScope = {
  groupId: GroupId
  context: MediaContext
  /** Matches media can point at, in the order they were played. */
  matches: readonly MatchChoice[]
  /** Everyone who may be named in a photo here, adults only. */
  people: readonly PlayerId[]
  /** A person's name as the group calls them. */
  nameOf: (id: PlayerId) => string
  viewerId: PlayerId
  standing: Standing
}

/** A line of play in a few words, for a chip or a list of choices. */
export function lineChoice(
  intl: IntlShape,
  nameOf: (id: PlayerId) => string,
  event: PlayEvent,
): LineChoice {
  const minute = event.minute === undefined ? undefined : minuteText(event.minute)
  const base = { id: event.id, minute, type: event.type }
  switch (event.type) {
    case 'goal':
      return {
        ...base,
        label:
          event.scorerId === undefined
            ? intl.formatMessage({ id: 'event.goal.unknown' })
            : intl.formatMessage(
                { id: event.penalty === true ? 'event.penaltyGoal.by' : 'event.goal.by' },
                { name: nameOf(event.scorerId) },
              ),
      }
    case 'ownGoal':
      return {
        ...base,
        label:
          event.playerId === undefined
            ? intl.formatMessage({ id: 'event.ownGoal' })
            : intl.formatMessage({ id: 'event.ownGoal.by' }, { name: nameOf(event.playerId) }),
      }
    case 'card':
      return {
        ...base,
        label: intl.formatMessage(
          { id: 'event.card.to' },
          { card: event.card, name: nameOf(event.playerId) },
        ),
      }
    case 'substitution':
      return { ...base, label: intl.formatMessage({ id: 'event.sub' }) }
    case 'moment': {
      const first = event.players[0]
      return {
        ...base,
        label:
          first === undefined
            ? intl.formatMessage({ id: 'event.moment.kind' }, { kind: event.kind })
            : intl.formatMessage(
                { id: 'event.moment.by' },
                { kind: event.kind, name: nameOf(first) },
              ),
      }
    }
  }
}

/** A match's lines that footage can show: everything but substitutions. */
export function lineChoices(
  intl: IntlShape,
  nameOf: (id: PlayerId) => string,
  events: Parameters<typeof timelineOf>[0],
): LineChoice[] {
  return timelineOf(events)
    .filter((event) => isPlayEvent(event) && event.type !== 'substitution')
    .map((event) => lineChoice(intl, nameOf, event))
}

/** "1:05", or "1:02:03" past an hour: a moment of a video. */
export function clockOf(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = String(total % 60).padStart(2, '0')
  return hours > 0
    ? `${String(hours)}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${String(minutes)}:${seconds}`
}
