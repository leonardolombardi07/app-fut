import { availabilityOpen, PersonId, type Instant } from '@repo/domain'
import { mapped } from './call-applications'
import { type Db } from './db'

/**
 * The row upgrade of the release that raises `rowShape.writes` to 18
 * (C30.15): every post that someone is free is stored again under
 * `personId`, and one that names a Player with someone behind it names that
 * Person, since a post is a person's. A Person, a guest's Player with nobody
 * behind it and an erased person's id stay as they are (`mapped`, as
 * `applicantsToPeople` decides).
 *
 * It stops before it writes, naming the post and the id, on an id that names
 * nobody, and on two open posts that would become one Person's: a person has
 * one open post, and which to keep is not the upgrade's to guess. Withdrawn
 * and lapsed posts are stored again too, and never collide. Run twice, the
 * second finds every post stored as it would store it and writes nothing.
 */
export function availabilitiesToPeople(
  db: Db,
  erased: ReadonlySet<string>,
  at: Instant,
): 'availabilities'[] {
  const posts = db.rows('availabilities')
  const unknown: string[] = []
  const open = new Map<string, string>()
  const twice: string[] = []
  const to = new Map<string, string>()
  for (const post of posts) {
    const next = mapped(db, erased, post.personId)
    if (next.kind === 'unknown') {
      unknown.push(`${post.id} ${post.personId}`)
      continue
    }
    const person = next.kind === 'map' ? next.to : post.personId
    to.set(post.id, person)
    if (!availabilityOpen(post, at)) continue
    const other = open.get(person)
    if (other === undefined) open.set(person, post.id)
    else twice.push(`${other} ${post.id} -> ${person}`)
  }
  if (unknown.length > 0) {
    throw new Error(
      `Availabilities to people: posts by someone who is neither a Person nor a Player, writing nothing: ${unknown.join('; ')}`,
    )
  }
  if (twice.length > 0) {
    throw new Error(
      `Availabilities to people: two open posts would be one Person's, writing nothing: ${twice.join('; ')}`,
    )
  }
  for (const post of posts) {
    db.put('availabilities', {
      ...post,
      personId: PersonId.parse(to.get(post.id) ?? post.personId),
    })
  }
  return posts.length > 0 ? ['availabilities'] : []
}
