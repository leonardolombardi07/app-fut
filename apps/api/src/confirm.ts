import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

/*
 * A confirmation: what lets an agent apply a command that concerns money or
 * trust, or takes something away (`needsConfirmation` in the contract), after
 * a dry run showed what it would do. The server keeps nothing for it: it is
 * an HMAC over
 *
 * - the actor it was issued to (the person, never the client),
 * - the command's name,
 * - a SHA-256 of the whole input, keys sorted (so the command id too),
 * - the digest of the effect the dry run found (`effectDigest` in store.ts),
 * - when it stops being good: five minutes after the dry run.
 *
 * Applying checks all five. The command id in the input makes it apply once:
 * a second apply with it changes nothing and is answered as applied, like
 * any retry (`write` in store.ts), and the effect digest refuses it when the
 * rows moved in between so that the command would no longer do what was
 * shown.
 *
 * It proves a dry run of exactly this happened for this person in the last
 * five minutes. It is not the person's approval: the same model receives it
 * and spends it (docs/backend.md, "Agents").
 */

export const confirmationTtlMs = 5 * 60_000

/** The secret: its own, else derived from an operator token of 32 characters or more; else none, and confirmations are refused. */
function secret(): string | null {
  const own = process.env.AGENT_CONFIRM_SECRET
  if (own !== undefined && own !== '') return own
  const admin = process.env.ADMIN_TOKEN
  /*
   * Every confirmation lets its holder test guesses of the key offline: a
   * short operator token is not derived from.
   */
  if (admin !== undefined && admin.length >= 32) {
    return createHash('sha256').update(`agent-confirm:${admin}`).digest('base64url')
  }
  return null
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, inner]) => [key, canonical(inner)]),
    )
  }
  return value
}

export function inputHash(input: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(canonical(input) ?? null))
    .digest('base64url')
}

type Bound = { actor: string; name: string; input: string; effect: string; expires: number }

function sign(key: string, bound: Bound): string {
  return createHmac('sha256', key)
    .update([bound.actor, bound.name, bound.input, bound.effect, String(bound.expires)].join('\n'))
    .digest('base64url')
}

/** A confirmation for this caller, command, input and effect; null when the server has no secret. */
export function issueConfirmation(
  actor: string,
  name: string,
  input: unknown,
  effect: string,
  now: number,
): { token: string; expiresAt: string } | null {
  const key = secret()
  if (key === null) return null
  const bound: Bound = {
    actor,
    name,
    input: inputHash(input),
    effect,
    expires: now + confirmationTtlMs,
  }
  const payload = Buffer.from(JSON.stringify([bound.effect, bound.expires])).toString('base64url')
  return {
    token: `${payload}.${sign(key, bound)}`,
    expiresAt: new Date(bound.expires).toISOString(),
  }
}

export type Checked =
  | { ok: true; effect: string }
  | { ok: false; reason: 'missing' | 'malformed' | 'expired' | 'mismatch' | 'unconfigured' }

/** Whether `token` confirms exactly this command, by this actor, with this input, now. */
export function checkConfirmation(
  token: string | undefined,
  actor: string,
  name: string,
  input: unknown,
  now: number,
): Checked {
  if (token === undefined || token === '') return { ok: false, reason: 'missing' }
  const key = secret()
  if (key === null) return { ok: false, reason: 'unconfigured' }
  const [payload = '', signature = ''] = token.split('.')
  let said: unknown
  try {
    said = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
  } catch {
    return { ok: false, reason: 'malformed' }
  }
  if (
    !Array.isArray(said) ||
    said.length !== 2 ||
    typeof said[0] !== 'string' ||
    typeof said[1] !== 'number'
  ) {
    return { ok: false, reason: 'malformed' }
  }
  const [effect, expires] = said as [string, number]
  const expected = Buffer.from(sign(key, { actor, name, input: inputHash(input), effect, expires }))
  const given = Buffer.from(signature)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { ok: false, reason: 'mismatch' }
  }
  if (now > expires) return { ok: false, reason: 'expired' }
  return { ok: true, effect }
}

/** The next step an agent should take, by why its confirmation was refused. */
export const confirmationAdvice: Record<Exclude<Checked, { ok: true }>['reason'], string> = {
  missing:
    'This command concerns money or trust, or removes something: dry-run it first (preview), show the person what it will do, then apply it with the confirmation the preview returned.',
  malformed: 'That is not a confirmation: dry-run the command again and use the one it returns.',
  expired: 'The confirmation expired (they last 5 minutes): dry-run the command again.',
  mismatch:
    'The confirmation is for another command, input or person: dry-run exactly this command with exactly this input (the same commandId) and use the confirmation it returns.',
  unconfigured:
    'This server cannot confirm commands (AGENT_CONFIRM_SECRET is unset and ADMIN_TOKEN is unset or shorter than 32 characters): ask the operator.',
}
