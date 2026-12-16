/*
 * What accounts meet on the API that is running, as rehearse.ps1 left it,
 * after a release and after its rollback: so a build that still names a
 * dropped column or table is caught where people would meet it, not only by
 * `health`, which reads no account.
 *
 * - Every account an earlier probe of this run signed in (their sessions are
 *   kept in <sessions file>) reads itself. The first probe of a run signs in
 *   the fixture's organizer, an account from before the chain, who also
 *   writes: their contact, and a guest of their group (`updatePlayer`), so
 *   the build after a release that changed a Player's shape reads one it
 *   wrote, through the list of players. Someone who only signed up has no Person yet (no profile), so
 *   may read but not act: that is the app, not a failure.
 * - Someone new signs up by emailed link, and is kept for the next probes.
 *
 * An emailed link is asked for at most once per address: the API allows one a
 * minute to an address. From one machine it allows five asks until a minute
 * passes with none, so an ask refused for that waits a minute and asks again. The link is read
 * from the API's own log, which a development build writes it to, so this is
 * for stores on this machine only. Each step is a JSON line; it exits 1 if any
 * answer is not a success.
 *
 *   node scripts/rehearse/probe.mjs <api url> <web url> <api log> <label> <sessions file>
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { client } from './api-client.mjs'

const [apiUrl, webUrl, logFile, label, sessionsFile] = process.argv.slice(2)
if (sessionsFile === undefined) {
  console.error('usage: probe.mjs <api url> <web url> <api log> <label> <sessions file>')
  process.exit(2)
}
const { call, sent, say, signIn, playersOf, failed, fail } = client(
  apiUrl,
  webUrl,
  logFile,
  'probe',
)

/** An account already signed in reads itself; one with a profile also writes. */
async function uses(who, { cookie, acts }) {
  say(`${who} reads their account`, await call('/api/account/state', undefined, cookie, 'GET'))
  if (!acts) return
  say(
    `${who} writes (setContact)`,
    await call(
      '/api/v1/commands/setContact',
      {
        commandId: `probe-${label}-${who.replaceAll(' ', '-')}`,
        input: { channel: 'whatsapp', entry: { value: '5521999990001', audience: 'groups' } },
      },
      cookie,
    ),
  )
  const players = await playersOf(who, cookie)
  if (players === undefined) return
  const guest = players.find(
    (player) => player.groupId !== undefined && player.personId === undefined,
  )
  if (guest === undefined) {
    say(`${who} finds a guest`, { status: 0, text: 'no guest in their groups' })
    return
  }
  say(
    `${who} rewrites a guest (updatePlayer)`,
    await sent(
      'updatePlayer',
      `probe-${label}-${who.replaceAll(' ', '-')}-player`,
      { playerId: guest.id, nickname: `probe ${label}` },
      cookie,
    ),
  )
  await playersOf(`${who} again`, cookie)
}

const sessions = existsSync(sessionsFile)
  ? JSON.parse(readFileSync(sessionsFile, 'utf8').replace(/^\uFEFF/, ''))
  : {}
try {
  if (Object.keys(sessions).length === 0) {
    const organizer = await signIn('organizer@rehearsal.test')
    if (organizer !== undefined) sessions.organizer = { cookie: organizer, acts: true }
  }
  for (const [who, session] of Object.entries(sessions)) await uses(who, session)
  const newcomer = await signIn(`probe-${label}-${Date.now().toString(36)}@rehearsal.test`)
  if (newcomer !== undefined) {
    say(
      `${label} newcomer reads itself`,
      await call('/api/account/state', undefined, newcomer, 'GET'),
    )
    sessions[`${label} newcomer`] = { cookie: newcomer, acts: false }
  }
} catch (error) {
  fail()
  console.log(
    JSON.stringify({
      probe: 'error',
      said: error instanceof Error ? error.message : String(error),
    }),
  )
}
writeFileSync(sessionsFile, JSON.stringify(sessions))
process.exit(failed() ? 1 : 0)
