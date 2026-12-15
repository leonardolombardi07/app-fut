import { randomUUID } from 'node:crypto'
import {
  CLIENT_INFO_META_KEY,
  McpServer,
  createMcpHandler,
  type CallToolResult,
  type ServerContext,
} from '@modelcontextprotocol/server'
import {
  commandDoc,
  commandDocs,
  commandNames,
  isPublicCommand,
  commands,
  needsConfirmation,
  isAgentQuery,
  publicQueryNames,
  queries,
  queryNames,
  type ApiError,
  type CommandName,
} from '@repo/domain'
import { type ApiResponse, type QueryResponse } from '@repo/mocks'
import { z } from 'zod'
import { applyCommand, dryRun, runQuery } from './agent'
import { buildCommit } from './build'
import { agentCallerOf, clientLabel, type AgentGrant, type Channel } from './channel'
import { currentRequest, note } from './context'
import { Behind, ensureNotBehind } from './migrations'
import { observe } from './observe'
import { limitedMessage, overLimit } from './limit'
import { type AgentScope } from './oauth'
import { agentsSignIn, challenge, challengeScopes } from './oauth-http'
import { NotConfigured, database } from './sql'
import { Importing, Outdated } from './store'

/*
 * `/api/mcp`: the contract as an MCP server, for a model acting for a person
 * (docs/backend.md, "Agents"). Streamable HTTP, stateless: every request
 * builds its server from the contract, so any instance answers any request.
 *
 * Tools, about twenty, not one per command (there are ~150, and a model
 * chooses worse from a long list and pays for every definition on every
 * turn):
 *
 * - every named query is its own read-only tool;
 * - the commands a pelada day is run with are their own tools;
 * - every other command is reached through `find_commands` and
 *   `describe_command` (read-only), `preview_command` (a dry run, read-only)
 *   and `run_command`.
 *
 * A command that concerns money or trust, or takes something away, is
 * applied only with the confirmation its dry run returned (`confirm.ts`).
 *
 * The person is an OAuth access token's (`oauth.ts`), with the scopes its
 * grant allows, or the session cookie's for a page of this app. Without
 * either, the answer is 401 with a challenge that sends a connector through
 * sign-in and consent; only where sign-in is not configured are the public
 * queries offered to nobody, as before.
 */

const serverVersion = buildCommit

/**
 * Commands with a tool of their own: the ones a pelada day is run with, none
 * needing a confirmation. `create_session` is apart: it sets no court cost.
 */
const directCommands = [
  'answerSession',
  'markPresence',
  'startSessionMatch',
  'recordGoal',
  'finishMatch',
] as const satisfies readonly CommandName[]

/**
 * What a tool call needs of a grant: `read` to look, `write` to apply a
 * command that needs no confirmation, `sensitive` for one flagged money,
 * trust or destructive (still behind its dry-run confirmation). Judged by the
 * command and its input, not by the tool: `run_command` reaches them all.
 */
function scopesFor(tool: string, args: unknown): AgentScope[] {
  function field(key: string): unknown {
    return typeof args === 'object' && args !== null ? Reflect.get(args, key) : undefined
  }
  const named = field('name')
  const flagged =
    typeof named === 'string' && isCommand(named) && needsConfirmation(named, field('input'))
  if (tool === 'run_command') return flagged ? ['sensitive'] : ['write']
  if (tool === 'preview_command') return flagged ? ['read', 'sensitive'] : ['read']
  if (tool === 'create_session' || (directCommands as readonly string[]).includes(camel(tool))) {
    return ['write']
  }
  return ['read']
}

function camel(name: string): string {
  return name.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase())
}

/** What a grant lacks for a tool call: empty when the call is within it, or there is no grant. */
function missingScopes(grant: AgentGrant | null, tool: string, args: unknown): AgentScope[] {
  if (grant === null) return []
  return scopesFor(tool, args).filter((scope) => !grant.scopes.includes(scope))
}

/** The tool call a JSON-RPC body asks for, if it is one. */
function toolCallOf(body: unknown): { tool: string; args: unknown } | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null
  if (Reflect.get(body, 'method') !== 'tools/call') return null
  const params: unknown = Reflect.get(body, 'params')
  if (typeof params !== 'object' || params === null) return null
  const tool: unknown = Reflect.get(params, 'name')
  return typeof tool === 'string' ? { tool, args: Reflect.get(params, 'arguments') } : null
}

const instructions = `This server runs football groups (peladas: pickup games) and championships for the signed-in person, with exactly that person's permissions.
Start with who_am_i: its groupId values are what most tools need. Ids of anything new are made by the caller: pass a fresh UUID.
Money is integer centavos (BRL). An unknown score is null, never 0.
Writes: the tools named after commands, or find_commands, then describe_command for the input schema, then run_command. Pass a fresh UUID as commandId and reuse it on a retry: the same commandId never applies twice.
A command flagged money, trust or destructive needs preview_command first: show the person its effect, then call run_command with the same input, the same commandId and the confirmation the preview returned (good for 5 minutes; a retry with the same commandId is answered as applied and changes nothing).`

function snake(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)
}

/** The next step a model should take after a refusal, by code. */
const nextStep: Record<ApiError['error']['code'], string> = {
  invalid: 'Fix the input: describe_command gives the command input schema.',
  unauthenticated:
    'The person is not signed in: ask them to sign in to the app in this browser, then retry.',
  forbidden:
    'The person may not do this (usually an organizer action, or a confirmation is missing): tell them, do not retry as is.',
  notFound: 'Check the id: who_am_i, group_overview and search give the ids the person can reach.',
  conflict: 'The data moved on: read it again with a query, then decide whether to retry.',
  simulated:
    'This check is not available yet (no provider is connected): tell the person, do not retry. A payment to the pot is recorded by an organizer.',
  unavailable:
    'This part of the app is not open yet: tell the person, do not retry. A court is booked with the venue directly for now; a booking already made can still be cancelled.',
  limited: 'Too many requests this minute: wait the seconds the answer gives, then retry once.',
}

function ok(result: unknown): CallToolResult {
  const structured =
    typeof result === 'object' && result !== null && !Array.isArray(result)
      ? (result as Record<string, unknown>)
      : { result }
  return {
    content: [{ type: 'text', text: JSON.stringify(structured) }],
    structuredContent: structured,
  }
}

function failed(error: ApiError['error']): CallToolResult {
  note({ outcome: error.code, refusal: error.message })
  const said = { error: { ...error, next: nextStep[error.code] } }
  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify(said) }],
    structuredContent: said,
  }
}

function fromQuery(response: QueryResponse): CallToolResult {
  return response.status === 200 ? ok(response.body.result) : failed(response.body.error)
}

function fromCommand(response: ApiResponse, commandId: string): CallToolResult {
  if (response.status === 204) return ok({ applied: true, commandId })
  if (response.status === 200) return ok({ applied: true, commandId })
  return failed(response.body.error)
}

/**
 * What the client calls itself: from the request's envelope (2026-07-28),
 * else its user agent. A 2025-era client names itself only in `initialize`,
 * which a stateless server does not keep for the calls after it.
 */
function clientOf(ctx: ServerContext, request: Request): string {
  const said: unknown = ctx.mcpReq.envelope?.[CLIENT_INFO_META_KEY as never]
  if (typeof said === 'object' && said !== null && 'name' in said) {
    const { name, version } = said as { name?: unknown; version?: unknown }
    if (typeof name === 'string') {
      return clientLabel(name, typeof version === 'string' ? version : undefined)
    }
  }
  return clientLabel(request.headers.get('user-agent')?.split(' ')[0])
}

const CommandCall = z.object({
  name: z.string().describe('The command name, as find_commands lists it.'),
  input: z.unknown().describe('The command input, as describe_command gives its schema.'),
  commandId: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .describe('A fresh UUID; the same one on a retry. Made for you when absent.'),
})

/** A command an assistant may find, read and send: the public contract (`isPublicCommand`). */
function isCommand(name: string): name is CommandName {
  const known = commandNames.find((command) => command === name)
  return known !== undefined && isPublicCommand(known)
}

function flagsOf(name: CommandName) {
  const flags = commandDoc(name)
  return {
    money: flags.money === true,
    trust: flags.trust === true,
    destructive: flags.destructive === true,
    needsConfirmation: needsConfirmation(name),
    ...(flags.undoneBy === undefined ? {} : { undoneBy: flags.undoneBy }),
  }
}

function unknownCommand(name: string): CallToolResult {
  return failed({
    code: 'notFound',
    message: `No command named ${name}: find_commands lists them.`,
  })
}

/**
 * A tool's body, kept from throwing into the SDK: it would answer the raw
 * message to the model as a success. What is thrown is noted as this
 * request's failure (logged and kept) and answered with the request's code.
 */
function guarded<Args>(
  work: (args: Args, ctx: ServerContext) => Promise<CallToolResult>,
): (args: Args, ctx: ServerContext) => Promise<CallToolResult> {
  return async (args, ctx) => {
    try {
      return await work(args, ctx)
    } catch (error) {
      const later = error instanceof Importing || error instanceof Outdated
      /* As `/api/v1` notes them: an import under way, or a build older than the rows. */
      note({
        outcome:
          error instanceof Importing
            ? 'unavailable'
            : error instanceof Outdated
              ? 'outdated'
              : 'error',
        error,
      })
      const code = currentRequest()?.requestId.slice(0, 8) ?? 'unknown'
      const said = {
        error: {
          code: later ? 'unavailable' : 'failed',
          message: later
            ? 'The server is being updated: try again in a minute.'
            : `The server failed (request ${code}). Nothing was applied unless a query shows it; retry once with the same commandId.`,
        },
      }
      return {
        isError: true,
        content: [{ type: 'text', text: JSON.stringify(said) }],
        structuredContent: said,
      }
    }
  }
}

/** A call outside what the person allowed this connection: refused, and said how to widen it. */
function outsideGrant(missing: readonly AgentScope[]): CallToolResult {
  return failed({
    code: 'forbidden',
    message: `This connection was not allowed to do this (it needs: ${missing.join(', ')}). The person can allow it by connecting the app again and saying yes to it; do not retry as is.`,
  })
}

/** The server for one request, for `actor` (or nobody), within `grant` when a token brought one. */
function serverFor(request: Request, actor: string | null, grant: AgentGrant | null): McpServer {
  const server = new McpServer(
    { name: 'app-fut', version: serverVersion },
    { instructions, capabilities: { tools: {} } },
  )
  function channel(ctx: ServerContext): Channel {
    if (grant !== null) {
      note({ channel: 'agent', client: grant.client })
      return { kind: 'agent', client: grant.client, scopes: grant.scopes }
    }
    const client = clientOf(ctx, request)
    note({ channel: 'agent', client })
    return { kind: 'agent', client }
  }
  /** The grant's answer for a tool call: a refusal, or `undefined` to go on. */
  function outside(tool: string, args: unknown): CallToolResult | undefined {
    const missing = missingScopes(grant, tool, args)
    return missing.length === 0 ? undefined : outsideGrant(missing)
  }

  const offered = (actor === null ? publicQueryNames : queryNames).filter(isAgentQuery)
  for (const name of offered) {
    const spec = queries[name]
    server.registerTool(
      snake(name),
      {
        description: spec.description,
        inputSchema: spec.input,
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      guarded(async (input: unknown, ctx: ServerContext) => {
        channel(ctx)
        note({ tool: snake(name), query: name })
        return outside(snake(name), input) ?? fromQuery(await runQuery(name, input, actor))
      }),
    )
  }
  if (actor === null) return server

  server.registerTool(
    'find_commands',
    {
      description:
        'Search the commands (every write the app can do) by words in their name or description. Answers names, descriptions and flags; describe_command gives one command input schema.',
      inputSchema: z.object({
        text: z.string().max(100).optional().describe('Words to look for; empty lists all.'),
        limit: z.number().int().min(1).max(200).default(25),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded((input: { text?: string | undefined; limit: number }, ctx: ServerContext) => {
      channel(ctx)
      note({ tool: 'find_commands' })
      const refused = outside('find_commands', input)
      if (refused !== undefined) return Promise.resolve(refused)
      const words = (input.text ?? '').toLowerCase().split(/\s+/).filter(Boolean)
      const found = commandNames
        .filter(isPublicCommand)
        .map((name) => {
          const haystack = `${name} ${commandDocs[name].description}`.toLowerCase()
          return { name, score: words.filter((word) => haystack.includes(word)).length }
        })
        .filter((entry) => words.length === 0 || entry.score > 0)
        .sort((a, b) => b.score - a.score)
      return Promise.resolve(
        ok({
          total: found.length,
          commands: found.slice(0, input.limit).map(({ name }) => ({
            name,
            description: commandDocs[name].description,
            ...flagsOf(name),
          })),
        }),
      )
    }),
  )

  server.registerTool(
    'describe_command',
    {
      description:
        'One command in full: what it does, its flags, the command that undoes it, and the JSON Schema of its input.',
      inputSchema: z.object({ name: z.string() }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded((input: { name: string }, ctx: ServerContext) => {
      channel(ctx)
      note({ tool: 'describe_command' })
      const refused = outside('describe_command', input)
      if (refused !== undefined) return Promise.resolve(refused)
      if (!isCommand(input.name)) return Promise.resolve(unknownCommand(input.name))
      const spec = commands[input.name]
      return Promise.resolve(
        ok({
          name: input.name,
          description: commandDocs[input.name].description,
          ...flagsOf(input.name),
          inputSchema: z.toJSONSchema(spec.input, { io: 'input', unrepresentable: 'any' }),
        }),
      )
    }),
  )

  server.registerTool(
    'preview_command',
    {
      description:
        'Dry-run a command: checks it under the same rules and answers whether it would be accepted and what it would change (counts per resource, money in centavos), storing nothing. For a command flagged money, trust or destructive it also answers the confirmation run_command needs: show the person the effect first.',
      inputSchema: CommandCall,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded(async (input: z.infer<typeof CommandCall>, ctx: ServerContext) => {
      channel(ctx)
      note({ tool: 'preview_command', command: input.name, dryRun: true })
      if (!isCommand(input.name)) return unknownCommand(input.name)
      const refused = outside('preview_command', input)
      if (refused !== undefined) return refused
      const commandId = input.commandId ?? randomUUID()
      const preview = await dryRun(
        input.name,
        { commandId, input: input.input },
        actor,
        grant?.scopes,
      )
      if (!preview.accepted) return failed(preview.error)
      return ok({ commandId, ...preview })
    }),
  )

  server.registerTool(
    'run_command',
    {
      description:
        'Apply a command for the person. A command flagged money, trust or destructive needs the confirmation from preview_command, with the same input and commandId. The same commandId never applies twice.',
      inputSchema: CommandCall.extend({
        confirmation: z
          .string()
          .optional()
          .describe('From preview_command, for a command that needs one.'),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    guarded(
      async (
        input: z.infer<typeof CommandCall> & { confirmation?: string | undefined },
        ctx: ServerContext,
      ) => {
        const via = channel(ctx)
        const commandId = input.commandId ?? randomUUID()
        note({ tool: 'run_command', command: input.name, commandId, durable: true })
        if (!isCommand(input.name)) return unknownCommand(input.name)
        const refused = outside('run_command', input)
        if (refused !== undefined) return refused
        const body = { commandId, input: input.input }
        return fromCommand(
          await applyCommand(input.name, body, actor, null, via, input.confirmation),
          commandId,
        )
      },
    ),
  )

  for (const name of directCommands) {
    const spec = commands[name]
    server.registerTool(
      snake(name),
      {
        description: commandDocs[name].description,
        inputSchema: z.object({
          input: spec.input,
          commandId: CommandCall.shape.commandId,
        }),
        annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false },
      },
      guarded(
        async (call: { input: unknown; commandId?: string | undefined }, ctx: ServerContext) => {
          const via = channel(ctx)
          const commandId = call.commandId ?? randomUUID()
          note({ tool: snake(name), command: name, commandId, durable: true })
          const refused = outside(snake(name), call)
          if (refused !== undefined) return refused
          const body = { commandId, input: call.input }
          return fromCommand(await applyCommand(name, body, actor, null, via, undefined), commandId)
        },
      ),
    )
  }

  /*
   * A court cost is money: this tool schedules the pelada at no cost, which
   * needs no confirmation, and the cost is set with setSessionCourtCost
   * through preview_command and run_command.
   */
  const NewSession = commands.createSession.input.omit({ courtCost: true })
  server.registerTool(
    'create_session',
    {
      description: `${commandDocs.createSession.description} This tool sets no court cost: set it after with setSessionCourtCost (money: preview_command, then run_command).`,
      inputSchema: z.object({ input: NewSession, commandId: CommandCall.shape.commandId }),
      annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false },
    },
    guarded(
      async (
        call: { input: z.input<typeof NewSession>; commandId?: string | undefined },
        ctx: ServerContext,
      ) => {
        const via = channel(ctx)
        const commandId = call.commandId ?? randomUUID()
        note({ tool: 'create_session', command: 'createSession', commandId, durable: true })
        const refused = outside('create_session', call)
        if (refused !== undefined) return refused
        const body = { commandId, input: { ...call.input, courtCost: 0 } }
        return fromCommand(
          await applyCommand('createSession', body, actor, null, via, undefined),
          commandId,
        )
      },
    ),
  )
  return server
}

/** Only pages of this app, or none (a client that is not a browser), may call. */
function originAllowed(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (origin === null) return true
  /* The web app's pages (`AUTH_URL`, the site's address), or the API's own address. */
  const allowed = new Set([new URL(request.url).origin])
  const site = process.env.AUTH_URL
  if (site !== undefined && URL.canParse(site)) allowed.add(new URL(site).origin)
  return allowed.has(origin)
}

function rpcError(status: number, message: string, headers: Record<string, string> = {}): Response {
  return new Response(
    JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message } }),
    {
      status,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
    },
  )
}

/** Why a bearer token signs nobody in, for a connector and a log line. Fixed text, no detail. */
const refusalText = {
  invalid: 'The access token is not valid: sign in again',
  audience: 'The access token was not issued for this server',
  noPlayer: 'The account has not finished signing up in the app',
  minor: 'This account cannot be used by an agent',
} as const

/** The request's JSON body, read from a copy: the MCP handler reads the request itself after. */
async function bodyOf(request: Request): Promise<unknown> {
  if (request.method !== 'POST') return undefined
  try {
    return await request.clone().json()
  } catch {
    return undefined
  }
}

async function answer(request: Request): Promise<Response> {
  if (!originAllowed(request)) {
    note({ outcome: 'forbidden' })
    return rpcError(403, 'Origin not allowed')
  }
  database()
  await ensureNotBehind()
  const caller = await agentCallerOf(request)
  if (caller.kind === 'refused') {
    note({
      caller: 'anonymous',
      channel: 'agent',
      outcome: 'unauthenticated',
      refusal: caller.reason,
    })
    if (caller.reason === 'minor' || caller.reason === 'noPlayer') {
      /* Not mended by signing in again: no challenge, or a connector would loop through consent. */
      return rpcError(403, refusalText[caller.reason])
    }
    return rpcError(
      401,
      refusalText[caller.reason],
      challenge(request, challengeScopes, {
        code: 'invalid_token',
        description: refusalText[caller.reason],
      }),
    )
  }
  const grant = caller.kind === 'grant' ? caller.grant : null
  const actor = grant?.actor ?? (caller.kind === 'cookie' ? caller.actor : null)
  note({ actor, caller: actor === null ? 'anonymous' : 'member', channel: 'agent' })
  if (grant !== null) note({ client: grant.client })
  if (actor === null && agentsSignIn()) {
    /* What makes a connector send the person through sign-in (MCP authorization). */
    note({ outcome: 'unauthenticated' })
    return rpcError(401, 'Sign-in required', challenge(request, challengeScopes))
  }
  const wait = await overLimit(request, actor, 'mcp')
  if (wait !== null) {
    note({ outcome: 'limited' })
    /* Read and dropped first, as `limitedAnswer` does: an unread body resets the connection. */
    if (request.body !== null && !request.bodyUsed)
      await request.arrayBuffer().catch(() => undefined)
    return rpcError(429, limitedMessage(wait), {
      'retry-after': String(wait),
    })
  }
  if (grant !== null) {
    /* Step-up: a call the grant does not cover is answered 403 with the scopes to ask for. */
    const call = toolCallOf(await bodyOf(request))
    const missing = call === null ? [] : missingScopes(grant, call.tool, call.args)
    if (missing.length > 0) {
      note({ outcome: 'forbidden', refusal: `Outside the grant: ${missing.join(' ')}` })
      /* All it has and what it lacks: a client asking for exactly these keeps its refresh token. */
      const wanted = [
        ...new Set([...grant.scopes, ...missing]),
        ...(grant.offline ? ['offline_access' as const] : []),
      ]
      return rpcError(
        403,
        'This connection was not allowed to do this',
        challenge(request, wanted, {
          code: 'insufficient_scope',
          description: `Needs ${missing.join(' ')}`,
        }),
      )
    }
  }
  const handler = createMcpHandler(() => serverFor(request, actor, grant), {
    legacy: 'stateless',
    responseMode: 'json',
  })
  const response = await handler.fetch(request)
  /*
   * Read whole before the request ends: a 2025-era call is answered as a
   * stream that the tool is still writing, and what it notes (the outcome, a
   * refusal to keep) belongs to this request's line.
   */
  const body = await response.arrayBuffer()
  return new Response(body, { status: response.status, headers: response.headers })
}

async function answerSafely(request: Request): Promise<Response> {
  try {
    return await answer(request)
  } catch (error) {
    if (error instanceof Behind) {
      note({ outcome: 'behind' })
      return rpcError(503, error.message)
    }
    if (error instanceof NotConfigured) {
      note({ outcome: 'unavailable' })
      return rpcError(503, 'This build runs on the prototype: there is no store')
    }
    note({ error })
    return rpcError(500, 'The server failed')
  }
}

/** `/api/mcp`, observed. Never throws. */
export function handleMcp(request: Request): Promise<Response> {
  return observe(request, () => answerSafely(request))
}
