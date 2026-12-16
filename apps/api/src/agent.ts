import {
  CommandEnvelope,
  accountRouteCommands,
  operatorCommands,
  operatorOnlyField,
  GroupId,
  commandNames,
  ledgerAccess,
  needsConfirmation,
  type ApiErrorCode,
  type CommandName,
  type CommandPreview,
  type RefusalReason,
  reasonOnWire,
} from '@repo/domain'
import {
  actorFrom,
  playerIn,
  standingIn,
  type ApiResponse,
  type QueryResponse,
  type WroteUncut,
} from '@repo/rules'
import { type Channel } from './channel'
import { codeLookupIn, codesOver, foundByCode, spendCode } from './codes-limit'
import { limitedMessage } from './limit'
import { mayFoundGroup } from './invite'
import { type AgentScope } from './oauth'
import { checkConfirmation, confirmationAdvice, issueConfirmation } from './confirm'
import { EffectChanged, effectDigest, execute, preview, read, type Effect } from './store'

/*
 * What the API and the MCP endpoint share for a caller that may be an agent:
 * named queries, dry runs, and applying a command that needs a confirmation.
 */

function isCommand(name: string): name is CommandName {
  return (commandNames as readonly string[]).includes(name)
}

const operatorRefusal = 'Only the operator restores this, on request'

/** A named query, answered from the rows as stored now, as `actor` (or as nobody). */
export async function runQuery(
  name: string,
  input: unknown,
  actor: string | null,
): Promise<QueryResponse> {
  return (await runQueryAt(name, input, actor)).result
}

/** The same, with how far the store had got when it was read (`changeSeqHeader`). */
export async function runQueryAt(
  name: string,
  input: unknown,
  actor: string | null,
): Promise<{ result: QueryResponse; seq: number }> {
  const lookup = actor === null ? undefined : codeLookupIn(name, input)
  if (actor === null || lookup === undefined) {
    return await read((backend) => backend.query(name, input, actor))
  }
  const wait = await codesWait(actor, lookup)
  if (wait !== null) return { result: wait, seq: 0 }
  const answered = await read((backend) => backend.query(name, input, actor))
  if (!foundByCode(answered.result)) await spendCode(actor, lookup)
  return answered
}

/**
 * Over the hour's misses for looking people up by code (`codes-limit.ts`):
 * the `limited` answer, else null. Here, so every channel spends it: the
 * web's queries and commands, a batch, and an agent's tools.
 */
async function codesWait(
  actor: string,
  groupId: GroupId,
): Promise<(ApiResponse & QueryResponse & { status: 429 }) | null> {
  const seconds = await codesOver(actor, groupId)
  if (seconds === null) return null
  return { status: 429, body: { error: { code: 'limited', message: limitedMessage(seconds) } } }
}

/**
 * The money of an effect as `actor` may see it (`ledgerAccess`): everyone's
 * positions, or the pot's and their own, or their own only. The entries are
 * the command's own, which the caller wrote. Never the confirmation's
 * digest, which stays over the whole effect so that applying still notices
 * a change the caller could not see.
 */
async function moneyFor(money: Effect['money'], actor: string | null): Promise<Effect['money']> {
  if (money.length === 0) return money
  const { result } = await read((_backend, db) =>
    money.map((group) => {
      const settings = db.rows('groups').find((row) => row.id === group.groupId)?.ledger
      /* The actor may be a Person (P2): their standing and their position are their Player's here. */
      const acting = actorFrom(db, actor)
      const groupId = GroupId.parse(group.groupId)
      const role = standingIn(db, groupId, acting)
      const party = acting === undefined ? actor : playerIn(db, groupId, acting)
      const sees = settings === undefined ? 'none' : ledgerAccess(role, settings).sees
      return {
        ...group,
        positions: group.positions.filter(
          (position) =>
            sees === 'everything' ||
            position.party === party ||
            (sees === 'spending' && position.party === 'pot'),
        ),
      }
    }),
  )
  return result
}

/**
 * A dry run, and for a command that needs one and was accepted, a
 * confirmation: not for an agent whose grant lacks `sensitive`, which could
 * not spend it (`applyCommand`).
 */
export async function dryRun(
  name: string,
  body: unknown,
  actor: string | null,
  scopes?: readonly AgentScope[],
): Promise<CommandPreview> {
  if (isCommand(name) && accountRouteCommands.has(name)) {
    return {
      accepted: false,
      status: 403,
      error: { code: 'forbidden', message: 'This is asked for on the account page only' },
      seq: 0,
    }
  }
  if (isCommand(name) && operatorCommands.has(name)) {
    return {
      accepted: false,
      status: 403,
      error: { code: 'forbidden', message: operatorRefusal },
      seq: 0,
    }
  }
  const envelope = CommandEnvelope.safeParse(body)
  if (isCommand(name) && operatorOnlyField(name, envelope.data?.input) !== null) {
    return {
      accepted: false,
      status: 403,
      error: { code: 'forbidden', message: 'Only the operator sends this field' },
      seq: 0,
    }
  }
  /* A dry run tells a held code from an unknown one as surely as the command: it spends the same budget. */
  const lookup =
    actor === null
      ? undefined
      : codeLookupIn(name, envelope.success ? envelope.data.input : undefined)
  const codes = actor === null || lookup === undefined ? null : await codesWait(actor, lookup)
  if (codes !== null) return { accepted: false, status: 429, error: codes.body.error, seq: 0 }
  const result = await preview(name, body, actor, envelope.success ? envelope.data.commandId : '')
  if (!result.accepted) {
    if (actor !== null && lookup !== undefined) await spendCode(actor, lookup)
    return result
  }
  const issued =
    actor !== null &&
    (scopes === undefined || scopes.includes('sensitive')) &&
    isCommand(name) &&
    needsConfirmation(name, envelope.success ? envelope.data.input : undefined)
      ? issueConfirmation(actor, name, body, effectDigest(result.effect), Date.now())
      : null
  return {
    accepted: true,
    alreadyApplied: result.alreadyApplied,
    effect: { ...result.effect, money: await moneyFor(result.effect.money, actor) },
    seq: result.seq,
    ...(issued === null ? {} : { confirmation: issued }),
  }
}

function refused(
  status: 403 | 409,
  code: ApiErrorCode,
  message: string,
  reason?: RefusalReason,
): ApiResponse {
  return { status, body: { error: { code, message, ...(reason === undefined ? {} : { reason }) } } }
}

/** Whether the command makes a group: `createGroup`, or a championship of no group (`newGroup`). */
function foundsGroup(name: string, input: unknown): boolean {
  if (name === 'createGroup') return true
  return (
    name === 'createCompetition' &&
    typeof input === 'object' &&
    input !== null &&
    Reflect.get(input, 'newGroup') !== undefined
  )
}

/**
 * A command applied for `actor` through `channel`. Through an agent, one
 * that needs a confirmation is refused without a good one, and refused when
 * what it would change is no longer what was confirmed.
 */
export async function applyCommand(
  name: string,
  body: unknown,
  actor: string,
  origin: string | null,
  channel: Channel,
  confirmation: string | undefined,
  /** Told what the command wrote into each subject (`POST /api/v1/commands`). */
  onWrote?: (wrote: WroteUncut[]) => void,
): Promise<ApiResponse> {
  if (isCommand(name) && accountRouteCommands.has(name)) {
    /* Asked for on the account's own page, after a fresh sign-in, and nowhere else (C27.14). */
    return refused(403, 'forbidden', 'This is asked for on the account page only')
  }
  if (isCommand(name) && operatorCommands.has(name)) {
    /* Bringing back what was deleted is done on request, by the operator (`backend.mjs restore`). */
    return refused(403, 'forbidden', operatorRefusal)
  }
  const envelope = CommandEnvelope.safeParse(body)
  const lookup = codeLookupIn(name, envelope.success ? envelope.data.input : undefined)
  if (lookup === undefined) {
    return await applyChecked(name, body, actor, origin, channel, confirmation, onWrote)
  }
  const codes = await codesWait(actor, lookup)
  if (codes !== null) return codes
  const response = await applyChecked(name, body, actor, origin, channel, confirmation, onWrote)
  /* An invitation the code did not reach, or refused for any other reason, spends a miss. */
  if (response.status !== 204) await spendCode(actor, lookup)
  return response
}

/** `applyCommand` past the code budget. */
async function applyChecked(
  name: string,
  body: unknown,
  actor: string,
  origin: string | null,
  channel: Channel,
  confirmation: string | undefined,
  onWrote?: (wrote: WroteUncut[]) => void,
): Promise<ApiResponse> {
  const envelope = CommandEnvelope.safeParse(body)
  const commandId = envelope.success ? envelope.data.commandId : ''
  if (isCommand(name) && operatorOnlyField(name, envelope.data?.input) !== null) {
    return refused(403, 'forbidden', 'Only the operator sends this field')
  }
  if (
    foundsGroup(name, envelope.success ? envelope.data.input : undefined) &&
    !mayFoundGroup(actor)
  ) {
    return refused(403, 'forbidden', 'New groups are by invitation for now')
  }
  if (channel.kind === 'agent' && channel.scopes !== undefined && isCommand(name)) {
    /* Within the grant the person allowed (`oauth.ts`), before anything else is looked at. */
    const needed = needsConfirmation(name, envelope.success ? envelope.data.input : undefined)
      ? 'sensitive'
      : 'write'
    if (!channel.scopes.includes(needed)) {
      return refused(
        403,
        'forbidden',
        `This connection was not allowed to do this (it needs: ${needed}). The person can allow it by connecting the app again.`,
      )
    }
  }
  if (
    channel.kind !== 'agent' ||
    !isCommand(name) ||
    !needsConfirmation(name, envelope.success ? envelope.data.input : undefined)
  ) {
    return await execute(name, body, actor, origin, commandId, channel, undefined, onWrote)
  }
  const checked = checkConfirmation(confirmation, actor, name, body, Date.now())
  if (!checked.ok) return refused(403, 'forbidden', confirmationAdvice[checked.reason])
  try {
    return await execute(
      name,
      body,
      actor,
      origin,
      commandId,
      channel,
      { effect: checked.effect },
      onWrote,
    )
  } catch (error) {
    if (!(error instanceof EffectChanged)) throw error
    return refused(
      409,
      'conflict',
      `${error.message}: dry-run it again and show the person the new effect.`,
      reasonOnWire({ id: 'changed' }),
    )
  }
}
