import { idErased, PlayerId, type PlayerLink } from '@repo/domain'
import { type Db } from './db'

/*
 * Who uploaded a photo is a Person (C30.17). A photo sits outside any group,
 * and outside a group a person is named by their Person
 * (docs/design/person-player.md, section 2.5), so a join of two Players never
 * leaves it naming a Player that is gone. A copy has always stored the
 * Person; an upload of a group's Player's face stored the uploader's Player
 * in that group until this release.
 */

/** Steps followed through joins before giving up: a join's line never names itself, so a chain ends. */
const maxSteps = 50

/**
 * The Person behind an uploader as stored, or `undefined` to keep it as it
 * is: a Person already, someone erased, or an id that names nobody (counted
 * by the pre-check, never guessed at).
 *
 * A Player stands for its Person, or the Person its erasure holds aside. A
 * Player linked once and unlinked since stands for the Person its last link
 * named, unless that person was erased. A Player joined away stands for the
 * Player it was joined into.
 */
export function personOfUploader(db: Db, id: string): string | undefined {
  if (db.get('people', id) !== undefined) return undefined
  const lines: readonly PlayerLink[] = db.rows('playerLinks')
  let current = id
  for (let step = 0; step < maxSteps; step += 1) {
    const player = db.get('players', current)
    if (player !== undefined) {
      const person = player.personId ?? player.erasureHold ?? lastLinked(lines, current)
      if (person === undefined || person === id || idErased(lines, person)) return undefined
      return person
    }
    const joined = lines.find((line) => line.kind === 'joined' && line.merged === current)
    if (joined === undefined) return undefined
    current = joined.playerId
  }
  return undefined
}

/** The Person the last link of this Player named, if it was ever linked. */
function lastLinked(lines: readonly PlayerLink[], playerId: string): string | undefined {
  let found: { at: string; personId: string } | undefined
  for (const line of lines) {
    if (line.kind !== 'linked' || line.playerId !== playerId) continue
    if (found === undefined || line.at >= found.at) found = { at: line.at, personId: line.personId }
  }
  return found?.personId
}

/**
 * The row upgrade: every stored photo names its uploader's Person, where the
 * stored id stands for one (`personOfUploader`). Whose photo it is never
 * changes. Run twice, the second finds nothing to map.
 */
export function photoUploadersToPeople(db: Db): 'photos'[] {
  let touched = false
  for (const photo of db.rows('photos')) {
    const person = personOfUploader(db, photo.uploadedBy)
    if (person === undefined) continue
    db.put('photos', { ...photo, uploadedBy: PlayerId.parse(person) })
    touched = true
  }
  return touched ? ['photos'] : []
}
