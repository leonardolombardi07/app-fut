import { displayName, type Player } from './player'

/*
 * Whether a name being typed for someone new is close to someone the group
 * already has, so the organizer can pick them instead of making a double.
 * Names are compared without case or accents; a typo of one letter (one
 * letter added, dropped, changed or two swapped) still matches in a name long
 * enough for that to mean anything.
 */

type Names = Pick<Player, 'firstName' | 'lastName' | 'nickname'>

/** The typed names, as the form holds them: empty is not given. */
export type TypedName = { firstName: string; lastName: string; nickname: string }

/** Below this length a name must match exactly: one letter off "Xis" is "Xi", "Xiz", "Kis". */
const typoMinLength = 4

/** How sure the match is, strongest first. */
export type LookAlikeReason = 'name' | 'nickname' | 'firstName'

export type LookAlike<Person> = { person: Person; reason: LookAlikeReason }

/** Without case, accents or extra spaces: "  Zóio " is "zoio". */
function folded(text: string | undefined): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * At most one edit apart (optimal string alignment: insert, delete, change or
 * swap two neighbours). Cut short as soon as two edits are certain.
 */
function oneEditApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (i === a.length || i === b.length) return Math.abs(a.length - b.length) <= 1
  const restA = a.slice(i + 1)
  const restB = b.slice(i + 1)
  if (a.length === b.length) {
    /* A changed letter, or two neighbours swapped. */
    return (
      restA === restB ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
    )
  }
  return a.length > b.length ? restA === b.slice(i) : a.slice(i) === restB
}

/** The same name, or one typo away when both are long enough for a typo to be told from another name. */
function near(a: string, b: string): boolean {
  if (a === '' || b === '') return false
  if (a === b) return true
  return Math.min(a.length, b.length) >= typoMinLength && oneEditApart(a, b)
}

function joined(first: string, last: string): string {
  return last === '' ? first : `${first} ${last}`
}

/**
 * Who in `people` the typed name is close to, the surest first, then by name.
 *
 * - `name`: the whole name, or the name shown, is the same give or take a typo;
 *   or first and last names each are.
 * - `nickname`: a nickname is someone's first name or nickname ("Tatu" typed as
 *   the name to show, and a Tatu already in the group), either way round.
 * - `firstName`: only a first name was typed, and someone has it. Weaker, as
 *   first names repeat, but nothing else was given to tell them apart.
 *
 * A last name alone never matches: brothers share it.
 */
export function lookAlikes<Person extends Names>(
  typed: TypedName,
  people: Iterable<Person>,
): LookAlike<Person>[] {
  const first = folded(typed.firstName)
  const last = folded(typed.lastName)
  const nickname = folded(typed.nickname)
  if (first === '' && nickname === '') return []
  const full = joined(first, last)
  const shown = nickname === '' ? full : nickname

  const found: LookAlike<Person>[] = []
  for (const person of people) {
    const theirFirst = folded(person.firstName)
    const theirLast = folded(person.lastName)
    const theirNickname = folded(person.nickname)
    const theirFull = joined(theirFirst, theirLast)
    const theirShown = theirNickname === '' ? theirFull : theirNickname

    const sameName =
      (first !== '' && near(full, theirFull)) ||
      near(shown, theirShown) ||
      (last !== '' && theirLast !== '' && near(first, theirFirst) && near(last, theirLast))
    const sameNickname =
      near(nickname, theirFirst) ||
      near(nickname, theirNickname) ||
      (last === '' && near(first, theirNickname))
    const sameFirst = last === '' && nickname === '' && near(first, theirFirst)

    const reason: LookAlikeReason | undefined = sameName
      ? 'name'
      : sameNickname
        ? 'nickname'
        : sameFirst
          ? 'firstName'
          : undefined
    if (reason !== undefined) found.push({ person, reason })
  }
  const order: Record<LookAlikeReason, number> = { name: 0, nickname: 1, firstName: 2 }
  return found.sort(
    (a, b) =>
      order[a.reason] - order[b.reason] ||
      displayName(a.person).localeCompare(displayName(b.person), 'pt-BR'),
  )
}
