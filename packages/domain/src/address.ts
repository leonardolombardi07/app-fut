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
 *
 * An address once used belongs to its championship or pelada for good: a
 * link already shared or printed must never open someone else's. The ones it
 * leaves are kept as `formerSlugs`, lead to it, and are taken for everyone
 * else; it may take one back.
 */

const minSlugLength = 3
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
const reservedSlugs: ReadonlySet<string> = new Set([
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
  'local',
  'ao-vivo',
  'descobrir',
  'perfil',
  'voce',
  'convite',
  'convites',
  'null',
  'undefined',
])

/** The shape of the ids the app makes (any UUID version: older rows are random, new ones time-ordered), in any case. */
const uuidShape = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** An address as the person typed it, made into the one form it is stored in. */
export function normalSlug(typed: string): string {
  return typed.trim().toLowerCase()
}

/** What carries addresses: a championship or a pelada. */
export type Addressed = {
  id: string
  slug?: string | undefined
  formerSlugs?: readonly string[] | undefined
}

/** How an address names a row: its id, its address now, or one it had (to be sent on). */
export type AddressMatch<Row> = { row: Row; by: 'id' | 'slug' | 'former' }

/** The row an id or an address names: the id first, then the address now, then a former one. */
export function rowAt<Row extends Addressed>(
  rows: readonly Row[],
  address: string,
): AddressMatch<Row> | undefined {
  const byId = rows.find((row) => row.id === address)
  if (byId !== undefined) return { row: byId, by: 'id' }
  const slug = normalSlug(address)
  const bySlug = rows.find((row) => row.slug === slug)
  if (bySlug !== undefined) return { row: bySlug, by: 'slug' }
  const byFormer = rows.find((row) => row.formerSlugs?.includes(slug) === true)
  return byFormer === undefined ? undefined : { row: byFormer, by: 'former' }
}

/** A row's addresses after it chooses `next` (`null`: none): the one it leaves stays its own. */
export function readdressed(
  row: Addressed,
  next: Slug | null,
): { slug: Slug | undefined; formerSlugs: Slug[] } {
  const kept = [...(row.formerSlugs ?? []), ...(row.slug === undefined ? [] : [row.slug])]
  const formerSlugs = [...new Set(kept)].filter((slug) => slug !== next)
  return { slug: next ?? undefined, formerSlugs }
}

export type SlugProblem = 'shape' | 'reserved' | 'idShaped' | 'taken'

/** What is taken already: every address in use and every id of a championship or a pelada. */
export type SlugsInUse = {
  /** Addresses in use or once used by others, lowercase. */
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

/**
 * What is taken for `owner`'s address: every other championship's and
 * pelada's id, address and former addresses. Deleted ones count too: their
 * addresses and ids may come back with them. The handler refuses by it, and
 * `addressFree` answers by it.
 */
export function slugsInUseOf(rows: readonly Addressed[], owner: string): SlugsInUse {
  const slugs = new Set<string>()
  const ids = new Set<string>()
  for (const row of rows) {
    if (row.id === owner) continue
    ids.add(row.id.toLowerCase())
    if (row.slug !== undefined) slugs.add(row.slug.toLowerCase())
    for (const former of row.formerSlugs ?? []) slugs.add(former.toLowerCase())
  }
  return { slugs, ids }
}
