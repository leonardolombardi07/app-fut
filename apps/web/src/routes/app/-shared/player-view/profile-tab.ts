import { z } from 'zod'

/*
 * Apart from the view on purpose: the profile's route reads this for its
 * address, and a route's search schema is loaded with the app's first script.
 */

/** A profile's tabs, named as they appear in the address. */
export const ProfileTab = z.enum([
  'geral',
  'habilidades',
  'atributos',
  'estatisticas',
  'avaliacoes',
  'caixa',
  'parecidos',
  /** Organizers only (`ties.view`); anyone else lands on the overview. */
  'afinidade',
])
export type ProfileTab = z.infer<typeof ProfileTab>
