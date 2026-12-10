import { type CareerOutside } from '@repo/domain'
import { useNamedQueries } from './named-queries'
import { useReady } from './ready'

/** The query takes no input: it is about the asker alone. */
const inputs = [{}] as const

/**
 * The viewer's own days in the groups they are not in now (left, or played
 * as a guest or hired goalkeeper), answered by the API (`careerOutside`):
 * a list gives them nothing of a group they are not in. Asked again when
 * their memberships change. Waits for its answer.
 */
export function useCareerOutside(): CareerOutside {
  useReady('memberships')
  const [answer] = useNamedQueries('careerOutside', inputs)
  return answer ?? { groups: [], peladas: [], championships: [] }
}
