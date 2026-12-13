import { QueryClient, useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { useViewer } from './viewer'
import { prototypeEnabled } from './prototype'

/*
 * Whether the signed-in person may make a group here: a group of their own,
 * or a championship of no group, which gets one (C27.2). While sign-up is by
 * invitation only `FOUNDERS` may (apps/api `invite.ts`), and a page that
 * offered it to anyone else would lead them into a refusal. Asked once per
 * session of the page; the commands still decide, so an older API that does
 * not say reads as allowed. The prototype has no such rule.
 */

const foundingClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, retry: 1, refetchOnWindowFocus: false } },
})

const State = z.object({
  account: z.object({ mayFoundGroup: z.boolean().default(true) }).nullable(),
})

async function askFounding(): Promise<boolean> {
  const response = await fetch('/api/account/state', {
    credentials: 'same-origin',
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`account state: ${String(response.status)}`)
  const state = State.safeParse(await response.json())
  /* Signed out, or an answer this build cannot read: nothing is offered. */
  return state.success && state.data.account?.mayFoundGroup === true
}

/**
 * `undefined` until known: offer nothing meanwhile, rather than an action
 * that may vanish. Not answered at all (offline, the API down): not offered.
 */
export function useMayFoundGroup(): boolean | undefined {
  /* Each account its own answer: one signed in after another is asked anew. */
  const account = useViewer().accountId
  const { data, isError } = useQuery(
    {
      queryKey: ['mayFoundGroup', account],
      queryFn: askFounding,
      enabled: !prototypeEnabled,
    },
    foundingClient,
  )
  if (prototypeEnabled) return true
  return isError ? false : data
}
