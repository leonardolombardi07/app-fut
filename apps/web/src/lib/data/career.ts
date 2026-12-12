import { type QueryInput, type QueryResult } from '@repo/domain'
import { useDeferredValue, useMemo } from 'react'
import { useNamedQueries } from './named-queries'
import { useReady } from './ready'

export type CareerAnswer = QueryResult<'career'>

/**
 * A person's career as the API serves it (`career`): their days and
 * championship games in every group, those they left and played in as a guest
 * included, cut by the period and group asked. Waits for the first answer.
 * Another period or group keeps the last answer drawn while the new one comes
 * (`pending`), so picking a chip never blanks the screen; a failed answer
 * throws to the screen's boundary.
 */
export function useCareerAnswer(input: QueryInput<'career'>): {
  answer: CareerAnswer
  pending: boolean
} {
  useReady('memberships')
  const asked = useDeferredValue(input)
  const inputs = useMemo(() => [asked], [asked])
  const [answer] = useNamedQueries('career', inputs)
  if (answer === undefined) throw new Error('career: no answer')
  return { answer, pending: asked !== input }
}
