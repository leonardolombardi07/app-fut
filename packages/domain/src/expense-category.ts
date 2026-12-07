import { z } from 'zod'

/** What money was spent on. The common costs of a pelada, then anything. */
export const ExpenseCategory = z.enum([
  'court',
  'goalkeeper',
  'referee',
  'equipment',
  'food',
  'other',
])
export type ExpenseCategory = z.infer<typeof ExpenseCategory>
