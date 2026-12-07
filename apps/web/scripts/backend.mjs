#!/usr/bin/env node
/*
 * The operator's commands for the real API, over `/api/admin/*`.
 *
 *   node scripts/backend.mjs setup                    create the tables (safe to repeat)
 *   node scripts/backend.mjs person <first> [last]    add a person; prints their sign-in link
 *   node scripts/backend.mjs people                   list everyone
 *   node scripts/backend.mjs link <playerId>          a new sign-in link for someone
 *   node scripts/backend.mjs export                   every row and the command log, as JSON
 *
 * The site comes from `--url <origin>` or `APP_URL`; the token from
 * `ADMIN_TOKEN`, never from an argument, so it stays out of the shell's history.
 */

const args = process.argv.slice(2)
const at = args.indexOf('--url')
const given = at === -1 ? undefined : args[at + 1]
if (at !== -1) args.splice(at, 2)
const site = (given ?? process.env.APP_URL ?? '').replace(/\/+$/, '')
const token = process.env.ADMIN_TOKEN ?? ''
const [action, ...rest] = args

function stop(message) {
  console.error(message)
  process.exit(1)
}

const usage =
  'Usage: node scripts/backend.mjs [--url <origin>] setup | person <first> [last] | people | link <playerId> | export'

if (action === undefined) stop(usage)
if (site === '') stop('Name the site with --url or APP_URL, e.g. --url http://localhost:3100')
if (token === '') stop('Set ADMIN_TOKEN to the token the server was started with')

async function call(method, path, body) {
  let response
  try {
    response = await fetch(`${site}/api/admin/${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    stop(`Could not reach ${site}: ${error instanceof Error ? error.message : String(error)}`)
  }
  const text = await response.text()
  let answer
  try {
    answer = JSON.parse(text)
  } catch {
    stop(`${String(response.status)} from ${path}: ${text.slice(0, 300)}`)
  }
  if (!response.ok) stop(`${String(response.status)} from ${path}: ${answer.error ?? text}`)
  return answer
}

/** The server answers with a path: it cannot know the origin it is reached by. */
function signInUrl(path) {
  return `${site}${path}`
}

if (action === 'setup') {
  await call('POST', 'setup')
  console.log('Tables are in place.')
} else if (action === 'person') {
  const [firstName, ...last] = rest
  if (firstName === undefined) stop('person needs a first name')
  const lastName = last.join(' ')
  const made = await call('POST', 'people', {
    firstName,
    ...(lastName === '' ? {} : { lastName }),
  })
  console.log(`playerId: ${made.playerId}`)
  console.log(`sign-in:  ${signInUrl(made.signIn)}`)
} else if (action === 'people') {
  const { people } = await call('GET', 'people')
  for (const person of people) {
    const name = [person.firstName, person.lastName].filter(Boolean).join(' ')
    console.log(`${person.id}  ${name}${person.nickname ? ` (${person.nickname})` : ''}`)
  }
  if (people.length === 0) console.log('Nobody yet.')
} else if (action === 'link') {
  const [playerId] = rest
  if (playerId === undefined) stop('link needs a player id (see: people)')
  const made = await call('POST', 'links', { playerId })
  console.log(`sign-in:  ${signInUrl(made.signIn)}`)
} else if (action === 'export') {
  console.log(JSON.stringify(await call('GET', 'export'), null, 2))
} else {
  stop(usage)
}
