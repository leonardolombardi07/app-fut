import { createFileRoute } from '@tanstack/react-router'

/*
 * The account beside the contract (`lib/server/account.ts`): which ways in
 * exist, saying one's name, claim links, and the devices signed in.
 */

async function answer({ request }: { request: Request }): Promise<Response> {
  const { handleAccount } = await import('@/lib/server/account')
  return handleAccount(request)
}

export const Route = createFileRoute('/api/account/$')({
  server: {
    handlers: { GET: answer, POST: answer, PUT: answer, DELETE: answer },
  },
})
