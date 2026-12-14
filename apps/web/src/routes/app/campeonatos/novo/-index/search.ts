import { GroupId } from '@repo/domain'
import { z } from 'zod'

/** `grupo` for a championship of no group: a group is made for it (C27.2). */
export const noGroup = 'nenhum'

/**
 * Whose championship it is: a group's, or none's. Absent: it is asked first
 * ("De qual grupo?"), unless there is only one answer. A stale or edited id
 * is dropped, and the screen says it found nothing.
 */
export const NewChampionshipSearch = z.object({
  grupo: z
    .union([z.literal(noGroup), GroupId])
    .optional()
    .catch(undefined),
})
export type NewChampionshipSearch = z.infer<typeof NewChampionshipSearch>
