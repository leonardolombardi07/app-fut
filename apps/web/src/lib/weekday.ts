/** Days of the week as the data stores them: 0 is Sunday. */
export const weekdays = [0, 1, 2, 3, 4, 5, 6] as const
export type Weekday = (typeof weekdays)[number]

/** A stored weekday as one of the seven, so its message id type-checks. Schemas keep it in range. */
export function asWeekday(value: number): Weekday {
  return weekdays.find((day) => day === value) ?? 0
}
