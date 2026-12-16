import { createQueryClient, type TaggedAnswer } from '@repo/api-client'
import {
  GroupId,
  historyFilterKeys,
  historyRangeKeys,
  isHistoryResource,
  queries,
  type HistoryFilter,
  type HistoryResource,
  type QueryInput,
  type PageQueryName,
  type QueryName,
  type QueryResult,
} from '@repo/domain'
import { apiOptions, ensureBackend } from './backend'

/*
 * The one place that asks the API a named query from the browser. It holds
 * every query's answer schema, so it is only ever imported on demand
 * (`named-queries.ts`): a static import would put those schemas in every
 * screen that reads data.
 */

const client = createQueryClient(apiOptions)

/** Ask a named query; `holds` is the `ETag` of the answer kept, told `held` while it is current. */
export async function askNamed<Name extends PageQueryName>(
  name: Name,
  input: QueryInput<Name>,
  holds?: string,
): Promise<TaggedAnswer<QueryResult<Name>>> {
  await ensureBackend()
  return client.queryTagged(name, input, holds)
}

/** Whether a kept key's input is still one this query takes (`confirmKept`): parsed, so a stale shape is never asked. */
export function inputFits<Name extends QueryName>(
  name: Name,
  input: unknown,
): input is QueryInput<Name> {
  return queries[name].input.safeParse(input).success
}

/** A history list's key, read back (`confirmKept`): `whole` for a narrowed read whole, else its first page. */
export type HistoryKey = {
  resource: HistoryResource
  groupId: GroupId
  filter: HistoryFilter
  whole: boolean | undefined
}

/** `['history', resource, viewer, groupId, filter]`, with `{ whole }` after it for a slice; else nothing. */
export function historyKeyOf(queryKey: readonly unknown[]): HistoryKey | undefined {
  if (queryKey.length !== 5 && queryKey.length !== 6) return undefined
  const [, resource, , group, rawFilter, slice] = queryKey
  if (typeof resource !== 'string' || !isHistoryResource(resource)) return undefined
  const groupId = GroupId.safeParse(group)
  const filter = filterOf(rawFilter)
  if (!groupId.success || filter === undefined) return undefined
  if (queryKey.length === 5) return { resource, groupId: groupId.data, filter, whole: undefined }
  if (typeof slice !== 'object' || slice === null || !('whole' in slice)) return undefined
  if (typeof slice.whole !== 'boolean') return undefined
  return { resource, groupId: groupId.data, filter, whole: slice.whole }
}

function filterOf(value: unknown): HistoryFilter | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const filter: HistoryFilter = {}
  for (const [key, field] of Object.entries(value)) {
    const known = [...historyFilterKeys, ...historyRangeKeys].find((one) => one === key)
    if (known === undefined || typeof field !== 'string') return undefined
    filter[known] = field
  }
  return filter
}
