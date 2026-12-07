import { z } from 'zod'

/*
 * A custom address: the readable part of `/c/{slug}` (a championship) and
 * `/p/{slug}` (a pelada), chosen by whoever may edit its settings. The id
 * address keeps working for ever, so an address never looks like an id and
 * an id is always looked up first.
 *
 * The schema on the rows holds only the shape (`Slug`): what is reserved can
 * grow, and a row stored before a word was reserved must still parse. Every
 * other rule is `slugProblem`, which the handler and the screen both ask.
 */

export const minSlugLength = 3
export const maxSlugLength = 40

/** Lowercase letters, digits and single hyphens between them. */
export const Slug = z
  .string()
  .min(minSlugLength)
  .max(maxSlugLength)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
export type Slug = z.infer<typeof Slug>

/**
 * Words no address may be: every first path segment the app serves, and
 * those a person could mistake for the app's own pages. A slug lives under
 * `/c/` or `/p/` today, but reserving these keeps a shorter address possible.
 */
export const reservedSlugs: ReadonlySet<string> = new Set([
  'app',
  'api',
  'assets',
  'c',
  'p',
  'i',
  'og',
  'catalog',
  'dev',
  'entrar',
  'sair',
  'manifest',
  'favicon',
  'robots',
  'sitemap',
  'admin',
  'administrador',
  'login',
  'logout',
  'signin',
  'signup',
  'cadastro',
  'conta',
  'www',
  'mail',
  'help',
  'ajuda',
  'suporte',
  'contato',
  'sobre',
  'termos',
  'privacidade',
  'seguranca',
  'status',
  'health',
  'blog',
  'static',
  'public',
  'novo',
  'nova',
  'editar',
  'config',
  'configuracoes',
  'campeonato',
  'campeonatos',
  'pelada',
  'peladas',
  'grupo',
  'grupos',
  'jogador',
  'jogadores',
  'liga',
  'ligas',
  'goleiro',
  'campo',
  'descobrir',
  'perfil',
  'voce',
  'convite',
  'convites',
  'null',
  'undefined',
])

/** The shape of the ids the app makes (`crypto.randomUUID`), in any case. */
const uuidShape = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** An address as the person typed it, made into the one form it is stored in. */
export function normalSlug(typed: string): string {
  return typed.trim().toLowerCase()
}

export type SlugProblem = 'shape' | 'reserved' | 'idShaped' | 'taken'

/** What is taken already: every address in use and every id of a championship or a pelada. */
export type SlugsInUse = {
  /** Addresses in use by others, lowercase. */
  slugs: ReadonlySet<string>
  /** Ids of championships and peladas, lowercase: an id address always wins over a slug. */
  ids: ReadonlySet<string>
}

/** Why `slug` cannot be an address, or `undefined` when it can. */
export function slugProblem(slug: string, inUse?: SlugsInUse): SlugProblem | undefined {
  if (!Slug.safeParse(slug).success) return 'shape'
  if (reservedSlugs.has(slug)) return 'reserved'
  if (uuidShape.test(slug)) return 'idShaped'
  if (inUse?.ids.has(slug)) return 'idShaped'
  if (inUse?.slugs.has(slug)) return 'taken'
  return undefined
}
