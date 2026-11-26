import { VenueId, type Session } from '@repo/domain'
import { z } from 'zod'

export const Sort = z.enum(['date', 'level', 'goals', 'players'])
export type Sort = z.infer<typeof Sort>

/** Which days: by where they are in their life, as the list's sections are. */
export const Show = z.enum(['all', 'upcoming', 'open', 'past'])
export type Show = z.infer<typeof Show>

/**
 * The list's state in the address, so going back from a day restores it and a
 * link shares it. A stale or edited link drops what it cannot read.
 */
export const SessionsSearch = z.object({
  busca: z.string().max(80).optional().catch(undefined),
  ordem: Sort.optional().catch(undefined),
  mostrar: Show.optional().catch(undefined),
  campo: VenueId.optional().catch(undefined),
  minhas: z.boolean().optional().catch(undefined),
})
export type SessionsSearch = z.infer<typeof SessionsSearch>

export type Filters = {
  query: string
  sort: Sort
  show: Show
  venue: VenueId | undefined
  /** Only days the viewer plays or played in. */
  mine: boolean
}

export function filtersOf(search: SessionsSearch): Filters {
  return {
    query: search.busca ?? '',
    sort: search.ordem ?? 'date',
    show: search.mostrar ?? 'all',
    venue: search.campo,
    mine: search.minhas ?? false,
  }
}

/** The address for a set of filters: defaults are left out, so a plain list has a plain URL. */
export function searchOf(filters: Filters): SessionsSearch {
  return {
    ...(filters.query === '' ? {} : { busca: filters.query }),
    ...(filters.sort === 'date' ? {} : { ordem: filters.sort }),
    ...(filters.show === 'all' ? {} : { mostrar: filters.show }),
    ...(filters.venue === undefined ? {} : { campo: filters.venue }),
    ...(filters.mine ? { minhas: true } : {}),
  }
}

export function isFiltered(filters: Filters): boolean {
  return (
    filters.query.trim() !== '' ||
    filters.show !== 'all' ||
    filters.venue !== undefined ||
    filters.mine
  )
}

/** A session still counts as the one happening for a few hours after it starts. */
const happeningFor = 3 * 60 * 60 * 1000

export type Phase = Exclude<Show, 'all'>

/** Coming up, played but not closed, or done (finished or called off). */
export function phaseOf(session: Session, now: string): Phase {
  if (session.status === 'finished' || session.status === 'cancelled') return 'past'
  const cutoff = new Date(new Date(now).getTime() - happeningFor).toISOString()
  return session.startsAt >= cutoff ? 'upcoming' : 'open'
}
