import { GroupId, can, codeIn } from '@repo/domain'
import { actorFrom, standingIn } from '@repo/mocks'
import { describeError, note, writeLine } from './context'
import { countOne, limitsOn, peekOne } from './limit'
import { read } from './store'

/*
 * Looking someone up by their code has a budget of its own, an hour long
 * (C27.16, docs/design/notes/code-finds-a-person.md section 4): `findPeople`
 * with a code and `inviteToGroup` with one spend it when they find nobody,
 * whatever channel sends them. A code is the only key to a person outside
 * every group the asker shares, and a guess is almost always a miss, so the
 * budget is what makes guessing codes pointless. A lookup that finds the
 * person costs nothing: an organizer adding a whole team by code in one
 * evening, a lookup and an invitation each, spends only their typos.
 *
 * Asked before the lookup runs (`codesOver`, which counts nothing) and spent
 * after it missed (`spendCode`): two lookups at the same instant may both
 * pass the last unit, which bounds nothing a guesser can use.
 *
 * Counted per account and per group. The group's count is spent only by its
 * own organizers: anyone else naming the group would be refused by the
 * command anyway, and must not be able to use up the organizers' budget.
 * Kept in `store_limits` beside the other counts (`countOne`), so no
 * migration. A count that fails lets the lookup through and is logged, as
 * every other budget does; `RATE_LIMITS=off` turns it off with them.
 */

type CodeBudget = { person: number; group: number }

/** Lookups that find nobody, an hour. */
export const defaultCodeBudget: CodeBudget = { person: 30, group: 60 }

/** `RATE_LIMIT_CODES=30,60`: an account's misses an hour, then a group's. */
export const codeBudgetVariable = 'RATE_LIMIT_CODES'

/** Values already warned about: a bad one is said once per instance. */
const warned = new Set<string>()

function codeBudget(): CodeBudget {
  const given = process.env[codeBudgetVariable]
  if (given === undefined || given.trim() === '') return defaultCodeBudget
  const match = /^\s*(\d+)\s*,\s*(\d+)\s*$/.exec(given)
  if (match) return { person: Number(match[1]), group: Number(match[2]) }
  if (!warned.has(given)) {
    warned.add(given)
    writeLine({
      level: 'warn',
      event: 'limit.config',
      variable: codeBudgetVariable,
      used: 'default',
    })
  }
  return defaultCodeBudget
}

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined
}

/**
 * The group a request looks a code up in, when it looks one up: `findPeople`
 * whose text is a code, or `inviteToGroup` that carries one. `input` is the
 * query's input, or the command's (inside its envelope).
 */
export function codeLookupIn(name: string, input: unknown): GroupId | undefined {
  const group = GroupId.safeParse(field(input, 'groupId'))
  if (!group.success) return undefined
  if (name === 'findPeople') {
    const text = field(input, 'text')
    return typeof text === 'string' && codeIn(text) !== undefined ? group.data : undefined
  }
  if (name === 'inviteToGroup') return field(input, 'code') === undefined ? undefined : group.data
  return undefined
}

/** Whether `actor` runs the roster of the group: only they spend its count. */
async function organizes(actor: string, groupId: GroupId): Promise<boolean> {
  const { result } = await read((_backend, db) => {
    const standing = standingIn(db, groupId, actorFrom(db, actor))
    return standing !== 'outsider' && can(standing, 'roster.edit')
  })
  return result
}

/**
 * Whether a code lookup's answer found someone by the code: `findPeople`
 * answered with a card reached by it. Anything else is a miss.
 */
export function foundByCode(answer: { status: number; body: unknown }): boolean {
  if (answer.status !== 200) return false
  const people = field(field(answer.body, 'result'), 'people')
  return Array.isArray(people) && people.some((card) => field(card, 'reach') === 'code')
}

/**
 * Whether `actor` may look a code up in `groupId` now: the seconds to wait
 * when the account, or the group they organize, has used its hour's misses,
 * else null. Counts nothing; never throws.
 */
export async function codesOver(actor: string, groupId: GroupId): Promise<number | null> {
  if (!limitsOn()) return null
  const budget = codeBudget()
  try {
    const own = await peekOne('codes', actor, 'hour')
    if (own.count >= budget.person) {
      note({ limit: 'codes' })
      return own.leftSeconds
    }
    if (!(await organizes(actor, groupId))) return null
    const group = await peekOne('codes', `g:${groupId}`, 'hour')
    if (group.count >= budget.group) {
      note({ limit: 'codes' })
      return group.leftSeconds
    }
    return null
  } catch (error) {
    writeLine({ level: 'error', event: 'limit.failed', kind: 'codes', error: describeError(error) })
    return null
  }
}

/** Spend one of the hour's misses: `actor`'s, and the group's when they organize it. Never throws. */
export async function spendCode(actor: string, groupId: GroupId): Promise<void> {
  if (!limitsOn()) return
  try {
    await countOne('codes', actor, 'hour')
    if (await organizes(actor, groupId)) await countOne('codes', `g:${groupId}`, 'hour')
  } catch (error) {
    writeLine({ level: 'error', event: 'limit.failed', kind: 'codes', error: describeError(error) })
  }
}
