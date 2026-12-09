import { GroupId } from '@repo/domain'
import { z } from 'zod'

/**
 * The group the championship is for. Absent: the viewer's home group. A
 * stale or edited id is dropped, and the screen says it found nothing.
 */
export const NewChampionshipSearch = z.object({
  grupo: GroupId.optional().catch(undefined),
})
export type NewChampionshipSearch = z.infer<typeof NewChampionshipSearch>
