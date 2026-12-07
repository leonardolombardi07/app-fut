import { createFileRoute } from '@tanstack/react-router'

/*
 * The MCP endpoint (`@/lib/server/mcp`): the contract as tools for a model
 * acting for a person. Imported on demand, so none of it reaches the browser.
 */

async function answer({ request }: { request: Request }): Promise<Response> {
  const { handleMcp } = await import('@/lib/server/mcp')
  return handleMcp(request)
}

export const Route = createFileRoute('/api/mcp')({
  server: {
    handlers: { GET: answer, POST: answer, DELETE: answer },
  },
})
