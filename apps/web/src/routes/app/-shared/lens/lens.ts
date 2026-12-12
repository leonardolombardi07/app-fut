import {
  AttributeGroup,
  groupValue,
  performanceBand,
  shownAge,
  type CountryCode,
  type Instant,
  type Performance,
  type PerformanceBand,
  type PlayerId,
  type Position,
} from '@repo/domain'
import { useMemo, useState } from 'react'
import { now, type GroupForm } from '@/lib/data'
import { type Squad } from '../use-squad'

export const factLenses = [
  'performance',
  'rating',
  'age',
  'country',
  'position',
  'goals',
  'games',
] as const
export type FactLens = (typeof factLenses)[number]
export type Lens = FactLens | AttributeGroup

export function isAttributeLens(lens: Lens): lens is AttributeGroup {
  return AttributeGroup.safeParse(lens).success
}

/** For someone from outside the group: only what the match itself shows. */
export const outsiderLenses: readonly FactLens[] = ['performance', 'position']
/** Where there is no match to perform in, as in a team. */
export const teamLenses: readonly FactLens[] = factLenses.filter((lens) => lens !== 'performance')

export type LensValue =
  | { kind: 'number'; value: number | null }
  | { kind: 'performance'; value: number; band: PerformanceBand }
  | { kind: 'country'; code: CountryCode | null }
  | { kind: 'position'; position: Position }

function readLens(
  lens: Lens,
  playerId: PlayerId,
  from: {
    squad: Squad
    form: Pick<GroupForm, 'records'> | undefined
    performances: ReadonlyMap<PlayerId, Performance> | undefined
    at: Instant
  },
): LensValue {
  const person = from.squad.byId.get(playerId)
  const unknown: LensValue = { kind: 'number', value: null }
  if (!person) return unknown
  if (isAttributeLens(lens)) {
    return { kind: 'number', value: groupValue(person.attributes, lens) }
  }
  switch (lens) {
    case 'performance': {
      const score = from.performances?.get(playerId)?.score
      return score === undefined
        ? unknown
        : { kind: 'performance', value: score, band: performanceBand(score) }
    }
    case 'rating':
      return { kind: 'number', value: person.score }
    case 'age':
      return { kind: 'number', value: shownAge(person.player, from.at) }
    case 'country':
      return { kind: 'country', code: person.player.country ?? null }
    case 'position':
      /* No position is unknown, shown as unknown is anywhere. */
      return person.position === undefined
        ? unknown
        : { kind: 'position', position: person.position }
    case 'goals':
    case 'games':
      return { kind: 'number', value: from.form?.records.get(playerId)?.[lens] ?? null }
  }
}

export function useLens(
  lens: Lens,
  squad: Squad,
  form: Pick<GroupForm, 'records'> | undefined,
  performances?: ReadonlyMap<PlayerId, Performance>,
): (playerId: PlayerId) => LensValue {
  const [at] = useState(now)
  return useMemo(
    () => (playerId) => readLens(lens, playerId, { squad, form, performances, at }),
    [lens, squad, form, performances, at],
  )
}
