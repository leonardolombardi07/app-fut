#!/usr/bin/env node
/*
 * The Vercel deployments of a copy of production (.github/workflows/copy.yml;
 * docs/operations.md, "A copy of production to try"), through Vercel's REST
 * API with VERCEL_TOKEN (and the team in VERCEL_ORG_ID).
 *
 *   budget --need <n> [--reserve <n>]   the deployments made in the last 24 hours, team-wide;
 *                                       fails when <n> more would leave fewer than <reserve>
 *                                       of the free plan's 100 (a release needs 3 or 4)
 *   remove --tag <value> [--keep <url,url>] [--dry]
 *                                       deletes every deployment of the web and API projects
 *                                       (VERCEL_PROJECT_ID, VERCEL_API_PROJECT_ID) whose meta
 *                                       `copyOf` is <value>, but those kept
 *   list --tag <value>                  prints their addresses
 *   names --forbid <regex> [--also <NAME,NAME>]
 *                                       the NAMES (never the values) of the Preview variables of
 *                                       both projects, and the names given with --also (what the
 *                                       workflow passes with --env); fails when one matches
 *   protected <https://address>         asks the address with no credential and fails unless
 *                                       Vercel's protection answers instead of the app (a new
 *                                       name's "not found" from Vercel is asked again, 90 s)
 *
 * Deployments are tagged at deploy time (`vercel deploy --meta copyOf=<value>`). Prints
 * addresses and counts only. COPY_VERCEL_STUB, a local address answering as Vercel would,
 * is for the local proof and refused on CI.
 */

import { setTimeout as pause } from 'node:timers/promises'
import { URLSearchParams } from 'node:url'

const [action, ...rest] = process.argv.slice(2)
const dry = rest.includes('--dry')

function option(name) {
  const at = rest.indexOf(name)
  return at === -1 ? undefined : rest[at + 1]
}

function line(event, fields = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...fields }))
}

/** A refusal: reported once, at the end, with exit code 1 (no process.exit with a request open). */
class Stopped extends Error {}

function stop(error) {
  throw new Stopped(error)
}

/** Vercel allows 100 deployments a day on the free plan, releases included. */
const daily = 100
const stub = process.env.COPY_VERCEL_STUB ?? ''
const base = stub === '' ? 'https://api.vercel.com' : stub
const token = process.env.VERCEL_TOKEN ?? ''
const team = process.env.VERCEL_ORG_ID ?? ''

/** A team's id goes in the query; a personal account's scope is the token's own. */
function scoped(path) {
  const glue = path.includes('?') ? '&' : '?'
  return team.startsWith('team_')
    ? `${base}${path}${glue}teamId=${encodeURIComponent(team)}`
    : `${base}${path}`
}

async function ask(path, method = 'GET') {
  if (stub !== '' && process.env.CI !== undefined)
    stop('COPY_VERCEL_STUB is for a local proof only')
  if (token === '') stop('VERCEL_TOKEN is not set')
  const response = await fetch(scoped(path), {
    method,
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) stop(`${method} ${path.split('?')[0]} answered ${String(response.status)}`)
  return method === 'DELETE' ? null : response.json()
}

/** Every deployment since `since` (ms), following Vercel's pages; a project's alone when given. */
async function deployments(since, project) {
  const found = []
  let until
  for (let page = 0; page < 20; page += 1) {
    const query = new URLSearchParams({ limit: '100', since: String(since) })
    if (project !== undefined) query.set('projectId', project)
    if (until !== undefined) query.set('until', String(until))
    const answer = await ask(`/v6/deployments?${query.toString()}`)
    const listed = Array.isArray(answer?.deployments) ? answer.deployments : []
    found.push(...listed)
    const next = answer?.pagination?.next
    if (typeof next !== 'number' || listed.length === 0) break
    until = next
  }
  return found
}

function addressOf(deployment) {
  return typeof deployment.url === 'string' ? `https://${deployment.url}` : '(no address)'
}

async function main() {
  if (action === 'protected') {
    /* http:// only for the local proof's stand-in. */
    const local = stub !== '' && process.env.CI === undefined
    const address =
      rest.find((arg) => arg.startsWith('https://') || (local && arg.startsWith('http://'))) ?? ''
    if (address === '') stop('protected needs an https:// address')
    /*
     * No token, no cookie, no bypass: what a stranger gets. Redirects are not followed.
     * A name given a second ago can answer Vercel's own "not found" (the header
     * x-vercel-error, no page of the app) until the edge knows it: that alone is asked
     * again, for a bounded time. A 200, the app's own 404 or any other answer fails at once.
     */
    function stranger() {
      return fetch(address, { redirect: 'manual', signal: AbortSignal.timeout(20_000) })
    }
    const patience = Number(process.env.COPY_ALIAS_WAIT_MS ?? '90000')
    const began = Date.now()
    let response = await stranger()
    let edge = response.headers.get('x-vercel-error') ?? ''
    while (response.status === 404 && edge !== '' && Date.now() - began < patience) {
      line('copy-deployments.not-yet', { address, status: 404, vercel: edge })
      await pause(5000)
      response = await stranger()
      edge = response.headers.get('x-vercel-error') ?? ''
    }
    const location = response.headers.get('location') ?? ''
    const body = response.status === 200 ? await response.text() : ''
    const walled =
      response.status === 401 ||
      response.status === 403 ||
      (response.status >= 300 && response.status < 400 && /vercel\.com/.test(location))
    if (!walled || body.includes('data-testid="landing-open"')) {
      stop(
        `${address} answered ${String(response.status)}${edge === '' ? '' : ` (${edge})`} to a stranger: it is not behind Vercel's protection`,
      )
    }
    line('copy-deployments.protected', { address, status: response.status })
    return
  }

  if (action === 'names') {
    const pattern = option('--forbid') ?? ''
    if (pattern === '') stop('names needs --forbid <regex>')
    const forbidden = new RegExp(pattern)
    const projectIds = [process.env.VERCEL_PROJECT_ID, process.env.VERCEL_API_PROJECT_ID].filter(
      (project) => project !== undefined && project !== '',
    )
    if (projectIds.length === 0) stop('VERCEL_PROJECT_ID and VERCEL_API_PROJECT_ID are not set')
    const names = new Set((option('--also') ?? '').split(',').filter(Boolean))
    for (const project of projectIds) {
      const answer = await ask(`/v10/projects/${encodeURIComponent(project)}/env`)
      const listed = Array.isArray(answer?.envs) ? answer.envs : []
      for (const variable of listed) {
        const targets = Array.isArray(variable?.target) ? variable.target : [variable?.target]
        /* A branch-scoped Preview variable counts too: the careful reading. */
        if (targets.includes('preview') && typeof variable.key === 'string') names.add(variable.key)
      }
    }
    const found = [...names].filter((name) => forbidden.test(name)).sort()
    if (found.length > 0) stop(`forbidden on a copy: ${found.join(', ')}`)
    line('copy-deployments.names', { names: [...names].sort() })
    return
  }

  if (action === 'budget') {
    const need = Number(option('--need') ?? '2')
    const reserve = Number(option('--reserve') ?? '10')
    if (!Number.isSafeInteger(need) || !Number.isSafeInteger(reserve))
      stop('--need and --reserve are counts')
    const made = (await deployments(Date.now() - 24 * 60 * 60 * 1000)).length
    const left = daily - made
    if (made + need > daily - reserve) {
      stop(
        `${String(made)} deployments in the last 24 hours: ${String(need)} more would leave fewer than ${String(reserve)} for a release`,
      )
    }
    line('copy-deployments.budget', { made, need, left: left - need })
    return
  }

  const tag = option('--tag') ?? ''
  if (!/^[a-z0-9-]{1,40}$/.test(tag)) stop('--tag must be a short lowercase name')
  if (action !== 'remove' && action !== 'list') stop(`unknown action: ${String(action)}`)

  const projects = [process.env.VERCEL_PROJECT_ID, process.env.VERCEL_API_PROJECT_ID].filter(
    (project) => project !== undefined && project !== '',
  )
  if (projects.length === 0) stop('VERCEL_PROJECT_ID and VERCEL_API_PROJECT_ID are not set')
  /* A copy lives days, never weeks: a branch of Neon expires in three. */
  const since = Date.now() - 30 * 24 * 60 * 60 * 1000
  const tagged = []
  for (const project of projects) {
    for (const deployment of await deployments(since, project)) {
      if (deployment?.meta?.copyOf === tag) tagged.push(deployment)
    }
  }

  if (action === 'list') {
    for (const deployment of tagged) console.log(addressOf(deployment))
    return
  }

  const kept = new Set((option('--keep') ?? '').split(',').filter(Boolean))
  for (const deployment of tagged) {
    const address = addressOf(deployment)
    if (kept.has(address)) continue
    if (typeof deployment.uid !== 'string') stop(`a deployment with no id: ${address}`)
    if (dry) {
      line('copy-deployments.would-remove', { address })
      continue
    }
    await ask(`/v13/deployments/${encodeURIComponent(deployment.uid)}`, 'DELETE')
    line('copy-deployments.removed', { address })
  }
  line('copy-deployments.done', { tagged: tagged.length, kept: kept.size })
}

try {
  await main()
} catch (error) {
  if (!(error instanceof Stopped)) throw error
  line('copy-deployments.failed', { error: error.message })
  process.exitCode = 1
}
