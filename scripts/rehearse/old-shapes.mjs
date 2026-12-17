/*
 * Rows in an older shape, written by production's own build through its own
 * commands, in the production step of rehearse.ps1, so that the candidate's
 * row upgrades have something of their kind to rewrite. Without them an
 * upgrade can apply to 0 rows and prove nothing (C30.17's first rehearsal).
 * The report's `oldShapes` counts what each upgrade has still to rewrite,
 * before and after the candidate; rehearse.ps1 checks those counts.
 *
 * What it writes, as the fixture's organizer (player-leo), whatever build is
 * production: what that build writes is the shape it writes, and a later
 * build's upgrade finds it or finds nothing to do.
 * - A post that they are free (`postAvailability`): stored under `playerId`
 *   by a build before C30.15's write release.
 * - A face for a guest of a group where their Player has an id of its own
 *   (`player-leo~group-macacos`): who uploaded it is that Player for a build
 *   before C30.17, the Person after.
 * The fixture holds the rest: calls that store their applications in an
 * array (C30.12).
 * Not a day's times from before C25.4: no build since that release writes
 * them, so the count stays 0 from its upgrade on (C30.18).
 *
 * The guest and the organizer's Player are found in the fixture the run
 * imported (read whole, as the API's subjects need the typed engine).
 *
 * Signs in once per run: the account is kept in <sessions file> for
 * probe.mjs, as probe.mjs keeps its own. Each step is a JSON line; it exits
 * 1 if any answer is not a success.
 *
 *   node scripts/rehearse/old-shapes.mjs <api url> <web url> <api log> <sessions file> <fixture>
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { client } from './api-client.mjs'

const [apiUrl, webUrl, logFile, sessionsFile, fixture] = process.argv.slice(2)
if (fixture === undefined) {
  console.error('usage: old-shapes.mjs <api url> <web url> <api log> <sessions file> <fixture>')
  process.exit(2)
}
const api = client(apiUrl, webUrl, logFile, 'oldShape')
const stamp = Date.now().toString(36)
/* The smallest bytes the API takes as a JPEG: it reads the type, not the picture. */
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])

const sessions = existsSync(sessionsFile)
  ? JSON.parse(readFileSync(sessionsFile, 'utf8').replace(/^\uFEFF/, ''))
  : {}
try {
  let cookie = sessions.organizer?.cookie
  if (cookie === undefined) {
    cookie = await api.signIn('organizer@rehearsal.test')
    if (cookie !== undefined) sessions.organizer = { cookie, acts: true }
  }
  if (cookie !== undefined) {
    api.say(
      'a post that they are free (postAvailability)',
      await api.sent(
        'postAvailability',
        `old-shape-post-${stamp}`,
        {
          availabilityId: `old-shape-post-${stamp}`,
          role: 'either',
          weekdays: [2, 4],
          periods: ['evening'],
          area: 'Tijuca',
        },
        cookie,
      ),
    )
    const players = readFileSync(fixture, 'utf8')
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line))
      .filter((line) => line.type === 'row' && line.resource === 'players' && line.data)
      .map((line) => (typeof line.data === 'string' ? JSON.parse(line.data) : line.data))
    /* A group where their own Player has an id of its own, so it is not their Person's. */
    const own = players.find(
      (player) =>
        player.personId === 'player-leo' &&
        player.id !== 'player-leo' &&
        player.standing?.kind === 'member' &&
        player.standing.role === 'admin',
    )
    const guest =
      own === undefined
        ? undefined
        : players.find(
            (player) =>
              player.groupId === own.groupId &&
              player.personId === undefined &&
              player.ageBand !== 'minor' &&
              player.ageBand !== 'withheld',
          )
    if (guest === undefined) {
      api.say('a guest where their Player has its own id', {
        status: 0,
        text: 'no such group or guest in the fixture',
      })
    } else {
      api.say(
        `a face for ${guest.id}, uploaded as ${own.id}`,
        await api.put(
          `/api/v1/photos/old-shape-photo-${stamp}?playerId=${encodeURIComponent(guest.id)}`,
          jpeg,
          'image/jpeg',
          cookie,
        ),
      )
    }
  }
} catch (error) {
  api.fail()
  console.log(
    JSON.stringify({
      oldShape: 'error',
      said: error instanceof Error ? error.message : String(error),
    }),
  )
}
writeFileSync(sessionsFile, JSON.stringify(sessions))
process.exit(api.failed() ? 1 : 0)
