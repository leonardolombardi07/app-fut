import { type CommandInput, type ResourceName, type Row } from '@repo/domain'
import { enqueue, type Mutation, type OptimisticCommand } from './subjects/outbox'
import { whenStoreOpen } from './subjects/store'

/*
 * An optimistic command through the outbox (architecture.md section 9): its
 * rows are laid over the held subjects at once, it is kept on the device and
 * the leader tab sends it. Nothing is read again when it is applied: what it
 * wrote comes back with its outcome.
 */

/**
 * `shown` resolves once its rows are on screen (at once when the store is
 * open); `saved` to whether the API applied it. A refusal has already been
 * undone and counted when `saved` resolves to false.
 */
export function sendWaiting<Name extends OptimisticCommand>(
  name: Name,
  input: CommandInput<Name>,
  rows: readonly Mutation[],
): { shown: Promise<void>; saved: Promise<boolean> } {
  const { saved } = enqueue(name, input, rows)
  return { shown: whenStoreOpen(), saved }
}

/** Rows a command puts, whole, as they will stand once applied. */
export function puts<Name extends ResourceName>(
  resource: Name,
  ...rows: readonly Row<Name>[]
): Mutation[] {
  return rows.map((put) => ({ resource, put }))
}

/** Rows a command takes away, by id. */
export function removes(resource: ResourceName, ...ids: readonly string[]): Mutation[] {
  return ids.map((remove) => ({ resource, remove }))
}
