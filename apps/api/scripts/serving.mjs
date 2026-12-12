#!/usr/bin/env node
/*
 * Which deployment answers a public address now: the release job reads it for
 * the API and the web app before it deploys anything, so a rollback promotes
 * exactly that one again (`vercel promote <id>`) rather than "the one before",
 * which a deployment made without its address in the same run may have become.
 *
 *   node scripts/serving.mjs <https://address> [--dry]
 *
 * Needs `VERCEL_TOKEN` and the project's `VERCEL_ORG_ID`. Prints the
 * deployment's id alone, or nothing when it cannot be learned (exit 0, with a
 * warning): the release goes on and a rollback stops and names the
 * command to type (`vercel rollback` without a deployment only reports).
 */

import { URL } from 'node:url'

const args = process.argv.slice(2)
const dry = args.includes('--dry')
const address = args.find((arg) => !arg.startsWith('--')) ?? ''

function warn(text) {
  console.error(`::warning::${text}`)
}

let host
try {
  host = new URL(address).host
} catch {
  warn(`serving.mjs: ${address || 'no address'} is not an address`)
  process.exit(0)
}

const team = process.env.VERCEL_ORG_ID ?? ''
/* A personal account's id is not a team's: Vercel takes `teamId` for teams only. */
const query = team.startsWith('team_') ? `?teamId=${encodeURIComponent(team)}` : ''
/* A local address answering as Vercel would, for the local proof only; never on CI. */
const stand = process.env.CI === undefined ? (process.env.SERVING_VERCEL_STUB ?? '') : ''
const request = `${stand === '' ? 'https://api.vercel.com' : stand}/v13/deployments/${encodeURIComponent(host)}${query}`

if (dry) {
  console.error(`would ask: GET ${request} (Authorization: Bearer <VERCEL_TOKEN>)`)
  process.exit(0)
}

const token = process.env.VERCEL_TOKEN ?? ''
if (token === '') {
  warn('serving.mjs: VERCEL_TOKEN is not set')
  process.exit(0)
}

try {
  const response = await fetch(request, { headers: { authorization: `Bearer ${token}` } })
  const answer = await response.json().catch(() => ({}))
  const id =
    typeof answer.id === 'string' ? answer.id : typeof answer.uid === 'string' ? answer.uid : ''
  if (!response.ok || !/^dpl_[A-Za-z0-9]+$/.test(id)) {
    warn(
      `What serves ${host} could not be learned (${String(response.status)}): a rollback will stop and name the command to type`,
    )
    process.exit(0)
  }
  console.log(id)
} catch (error) {
  warn(
    `What serves ${host} could not be learned (${error instanceof Error ? error.name : 'error'}): a rollback will stop and name the command to type`,
  )
}
