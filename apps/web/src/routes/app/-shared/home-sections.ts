import { type MessageKey } from '@repo/i18n'

/*
 * The group home's sections that a link can land on, shared by the home
 * (which puts the ids on them) and the rail's Resumo card (which lists them).
 * Only sections the home always shows: a card must never lead to nothing.
 * No data here, so the shell can carry it.
 */
export const homeSections = {
  recent: 'peladas-e-campeonatos',
  todo: 'para-resolver',
  mine: 'seus-numeros',
  stats: 'estatisticas',
  places: 'no-grupo',
} as const

export type HomeSection = keyof typeof homeSections

/** In the order a phone reads the home. */
export const homeSectionLinks: readonly { section: HomeSection; label: MessageKey }[] = [
  { section: 'recent', label: 'nav.card.overview.recent' },
  { section: 'todo', label: 'nav.card.overview.todo' },
  { section: 'mine', label: 'nav.card.overview.mine' },
  { section: 'places', label: 'nav.card.overview.places' },
  { section: 'stats', label: 'nav.card.overview.stats' },
]
