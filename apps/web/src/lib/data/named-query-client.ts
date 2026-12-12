import { createQueryClient, type TaggedAnswer } from '@repo/api-client'
import { type QueryInput, type QueryName, type QueryResult } from '@repo/domain'
import { apiOptions, ensureBackend } from './backend'

/*
 * The one place that asks the API a named query from the browser. It holds
 * every query's answer schema, so it is only ever imported on demand
 * (`named-queries.ts`): a static import would put those schemas in every
 * screen that reads data.
 */

const client = createQueryClient(apiOptions)

/** Ask a named query; `holds` is the `ETag` of the answer kept, told `held` while it is current. */
export async function askNamed<Name extends QueryName>(
  name: Name,
  input: QueryInput<Name>,
  holds?: string,
): Promise<TaggedAnswer<QueryResult<Name>>> {
  await ensureBackend()
  return client.queryTagged(name, input, holds)
}
