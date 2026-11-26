import { GameFormat, VenueId } from '@repo/domain'
import { z } from 'zod'

export const Sort = z.enum(['date', 'name', 'teams', 'progress'])
export type Sort = z.infer<typeof Sort>

/** Which championships: by where they are in their life, as the list's sections are. */
export const Show = z.enum(['all', 'running', 'upcoming', 'finished'])
export type Show = z.infer<typeof Show>

/**
 * The list's state in the address, so going back from a championship restores
 * it and a link shares it. A stale or edited link drops what it cannot read.
 */
export const CompetitionsSearch = z.object({
  busca: z.string().max(80).optional().catch(undefined),
  ordem: Sort.optional().catch(undefined),
  mostrar: Show.optional().catch(undefined),
  campo: VenueId.optional().catch(undefined),
  modalidade: GameFormat.optional().catch(undefined),
  meus: z.boolean().optional().catch(undefined),
})
export type CompetitionsSearch = z.infer<typeof CompetitionsSearch>

export type Filters = {
  query: string
  sort: Sort
  show: Show
  venue: VenueId | undefined
  format: GameFormat | undefined
  /** Only championships the viewer is registered in. */
  mine: boolean
}

export function filtersOf(search: CompetitionsSearch): Filters {
  return {
    query: search.busca ?? '',
    sort: search.ordem ?? 'date',
    show: search.mostrar ?? 'all',
    venue: search.campo,
    format: search.modalidade,
    mine: search.meus ?? false,
  }
}

/** The address for a set of filters: defaults are left out, so a plain list has a plain URL. */
export function searchOf(filters: Filters): CompetitionsSearch {
  return {
    ...(filters.query === '' ? {} : { busca: filters.query }),
    ...(filters.sort === 'date' ? {} : { ordem: filters.sort }),
    ...(filters.show === 'all' ? {} : { mostrar: filters.show }),
    ...(filters.venue === undefined ? {} : { campo: filters.venue }),
    ...(filters.format === undefined ? {} : { modalidade: filters.format }),
    ...(filters.mine ? { meus: true } : {}),
  }
}

export function isFiltered(filters: Filters): boolean {
  return (
    filters.query.trim() !== '' ||
    filters.show !== 'all' ||
    filters.venue !== undefined ||
    filters.format !== undefined ||
    filters.mine
  )
}
