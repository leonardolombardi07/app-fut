import { z } from 'zod'
import { ApiError } from './contract'

/*
 * Apart from the contract so the app, which imports the contract for every
 * write and never dry-runs, does not build this schema.
 */

/** What a dry run answers: whether the command would be accepted, and what it would change. */
export const CommandPreview = z.discriminatedUnion('accepted', [
  z.object({
    accepted: z.literal(true),
    /** The command id was applied before: sending it again changes nothing. */
    alreadyApplied: z.boolean(),
    /** Counts and amounts, never a row's content. Amounts are centavos. */
    effect: z.object({
      resources: z.array(
        z.object({
          resource: z.string(),
          created: z.number().int(),
          changed: z.number().int(),
          removed: z.number().int(),
        }),
      ),
      rows: z.number().int(),
      deleted: z.number().int(),
      restored: z.number().int(),
      money: z.array(
        z.object({
          groupId: z.string(),
          entries: z.array(
            z.object({ id: z.string(), kind: z.string(), amount: z.number().int().nullable() }),
          ),
          positions: z.array(
            z.object({
              party: z.string(),
              before: z.number().int(),
              after: z.number().int(),
              change: z.number().int(),
            }),
          ),
        }),
      ),
      ids: z.number().int(),
    }),
    /** For a command that needs one: what applies it, in `x-confirmation`, until `expiresAt`. */
    confirmation: z.object({ token: z.string(), expiresAt: z.string() }).optional(),
    seq: z.number().int(),
  }),
  z.object({
    accepted: z.literal(false),
    status: z.number().int(),
    error: ApiError.shape.error,
    seq: z.number().int(),
  }),
])
export type CommandPreview = z.infer<typeof CommandPreview>
