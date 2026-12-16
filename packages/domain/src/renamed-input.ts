import type { z } from 'zod'

/**
 * An input field renamed in C30.15, named for what it holds (a Person, an
 * applicant, a member's Player). Older builds and agents still send the old
 * name, kept beside it, deprecated, for 30 days: a command carries one of the
 * two, or both alike. Two that differ are refused, never one picked over the
 * other.
 */
export function renamedField(fresh: string, old: string) {
  return (input: Record<string, unknown>, ctx: z.RefinementCtx): void => {
    const given = input[fresh]
    const before = input[old]
    if (given === undefined && before === undefined) {
      ctx.addIssue({ code: 'custom', path: [fresh], message: `${fresh} is required` })
    } else if (given !== undefined && before !== undefined && given !== before) {
      ctx.addIssue({
        code: 'custom',
        path: [old],
        message: `${old} is the old name of ${fresh}: send one, or both alike`,
      })
    }
  }
}

/** The value of a renamed field, whichever name it came under (`renamedField` saw one of them). */
export function renamedValue<Fresh, Old>(
  given: Fresh | undefined,
  before: Old | undefined,
): NonNullable<Fresh | Old> {
  const value = given ?? before
  if (value === undefined || value === null) {
    throw new Error('A renamed field came under neither name')
  }
  return value
}
