/*
 * The championships of production-shape.ndjson, made as production's web app
 * (73e808bf) makes them, through its API: ids are UUIDs, as the app mints
 * them, so a game's id runs past 100 characters
 * (`<championship>.liga.<team>~<team>`), which no slug of the sample data
 * does (C27.20: the candidate refused such an id in a history filter, and no
 * rehearsal met one). The ids, command ids and the times of play are fixed
 * here, so running it again makes the same ids (what the server stamps, such
 * as when a command arrived, is new).
 *
 * - "Copa do Dono": a league of four in Quinta, the organizer's group, with
 *   rosters set on the board; one game finished with goals, one being played,
 *   one won by walkover, three not started.
 * - "Mata-mata do Dono": a knockout of four, its semifinals not started.
 *
 * How the fixture got them:
 * production's migrations on an empty PGlite folder, production's API
 * (73e808bf) on it, the fixture as it was imported (`backend.mjs import`),
 * then this script, then `backend.mjs export`. It reads whole lists, which only that
 * build answers: run it against 73e808bf alone. The lines the export gained
 * (rows, commands, the meta line's seq) went into the fixture; the sign-in it
 * makes (a session, an emailed link) is left out.
 *
 *   node scripts/rehearse/championship-shape.mjs <api url> <web url> <api log>
 *
 * Signs in organizer@rehearsal.test by the emailed link, read from the API's
 * own log (a build with no mail writes it there): this machine only.
 */
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { URL } from 'node:url'

const [apiUrl, webUrl, logFile] = process.argv.slice(2)
if (logFile === undefined) {
  console.error('usage: championship-shape.mjs <api url> <web url> <api log>')
  process.exit(2)
}
const web = new URL(webUrl)
const headers = {
  origin: web.origin,
  'x-forwarded-host': web.host,
  'x-forwarded-proto': web.protocol.replace(':', ''),
  'content-type': 'application/json',
}

function logText() {
  try {
    return readFileSync(logFile, 'utf8')
  } catch {
    return ''
  }
}

async function call(path, body, cookie, method = 'POST') {
  const answer = await fetch(apiUrl + path, {
    method,
    headers: { ...headers, ...(cookie === undefined ? {} : { cookie }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return {
    status: answer.status,
    text: await answer.text(),
    cookies: answer.headers.getSetCookie(),
  }
}

async function signIn(email) {
  const before = logText().length
  const asked = await call('/api/auth/sign-in/magic-link', { email })
  if (asked.status !== 200) throw new Error(`asking for a link: ${String(asked.status)}`)
  let token
  for (let attempt = 0; attempt < 40 && token === undefined; attempt++) {
    token = /#([A-Za-z0-9_-]{10,})/.exec(logText().slice(before))?.[1]
    if (token === undefined) await sleep(250)
  }
  if (token === undefined) throw new Error('no link in the log')
  const verified = await call('/api/account/verify', { token })
  if (verified.status !== 200) throw new Error(`signing in: ${String(verified.status)}`)
  return verified.cookies.map((cookie) => cookie.split(';')[0]).join('; ')
}

const cookie = await signIn('organizer@rehearsal.test')

async function rows(resource) {
  const answer = await call(`/api/v1/${resource}`, undefined, cookie, 'GET')
  if (answer.status !== 200) throw new Error(`reading ${resource}: ${String(answer.status)}`)
  return JSON.parse(answer.text).rows
}

/* Command ids from one fixed stem, numbered in the order sent. */
let sent = 0
async function send(name, input) {
  sent += 1
  const commandId = `c2720000-0000-4000-8000-${String(sent).padStart(12, '0')}`
  const answer = await call(`/api/v1/commands/${name}`, { commandId, input }, cookie)
  console.log(JSON.stringify({ step: name, status: answer.status }))
  if (answer.status >= 300)
    throw new Error(`${name}: ${String(answer.status)} ${answer.text.slice(0, 200)}`)
}

/* Fixed instants, the day after the fixture's: a re-make writes the same times. */
function at(minute) {
  return new Date(Date.UTC(2026, 11, 13, 12, minute)).toISOString()
}

const groupId = 'group-quinta'
const members = (await rows('memberships'))
  .filter((row) => row.groupId === groupId && row.removedAt === undefined)
  .map((row) => row.playerId)
  .sort()
const players = members.slice(0, 12)

/* ------------------------------- The league ------------------------------- */

const league = '27455656-58d6-4c23-af1e-3cccf441522a'
const teams = [
  '06d4477a-506d-4998-acbe-8f6cace0f1db',
  '5fb95d5e-2c61-4c8c-98d7-8d3f56ed8e3d',
  'b9a89e0c-9206-45d3-8fc8-f22030f6b321',
  'e7515e4c-b73c-4035-84c7-46c854542e71',
]
await send('createCompetition', {
  competitionId: league,
  name: 'Copa do Dono',
  format: 'society',
  groupId,
  venueId: 'venue-aterro',
  playersPerTeam: 5,
  startsAt: '2026-12-13T09:00',
  endsAt: '2027-01-30T23:59',
  matchMinutes: 20,
  restMinutes: 5,
  preset: 'league',
  timeZone: 'America/Sao_Paulo',
  stages: [
    {
      id: 'liga',
      kind: 'league',
      legs: 1,
      name: 'Pontos corridos',
      points: { win: 3, draw: 1, loss: 0 },
      entries: [{ kind: 'registered' }],
      seeding: { kind: 'order' },
      walkover: { goals: 3 },
      tiebreakers: [
        'wins',
        'goalDifference',
        'goalsFor',
        'headToHead',
        'fewerReds',
        'fewerYellows',
      ],
    },
  ],
  teams: teams.map((teamId, index) => ({ teamId, name: `Time ${String(index + 1)}` })),
  players,
})
let competition = (await rows('competitions')).find((row) => row.id === league)
await send('changeCompetitionTeams', {
  competitionId: league,
  changes: competition.teams.map((team, index) => {
    const roster = players.slice(index * 3, index * 3 + 3)
    const size = team.lineup.slots.length
    const slots = [...roster, ...Array(Math.max(0, size - roster.length)).fill(null)].slice(0, size)
    return { teamId: team.id, before: team, after: { ...team, lineup: { ...team.lineup, slots } } }
  }),
})
competition = (await rows('competitions')).find((row) => row.id === league)
const games = (await rows('matches'))
  .filter((row) => row.context?.competitionId === league)
  .sort((a, b) => a.id.localeCompare(b.id))
if (games.length !== 6) throw new Error(`the league made ${String(games.length)} games, not 6`)
function roster(teamId) {
  return competition.teams.find((team) => team.id === teamId).lineup.slots.filter(Boolean)
}
function eventId(n) {
  return `e2720000-0000-4000-8000-${String(n).padStart(12, '0')}`
}
const [finished, live, walkover] = games
await send('startMatch', { matchId: finished.id, at: at(0) })
await send('recordGoal', {
  eventId: eventId(1),
  matchId: finished.id,
  at: at(3),
  seq: 0,
  teamId: finished.homeTeamId,
  scorerId: roster(finished.homeTeamId)[0],
  assistId: roster(finished.homeTeamId)[1],
})
await send('recordGoal', {
  eventId: eventId(2),
  matchId: finished.id,
  at: at(9),
  seq: 1,
  teamId: finished.awayTeamId,
  scorerId: roster(finished.awayTeamId)[0],
})
await send('recordGoal', {
  eventId: eventId(3),
  matchId: finished.id,
  at: at(15),
  seq: 2,
  teamId: finished.homeTeamId,
})
await send('finishMatch', { matchId: finished.id, at: at(20) })
await send('startMatch', { matchId: live.id, at: at(25) })
await send('recordGoal', {
  eventId: eventId(4),
  matchId: live.id,
  at: at(31),
  seq: 0,
  teamId: live.awayTeamId,
  scorerId: roster(live.awayTeamId)[2],
})
await send('recordWalkover', {
  eventId: eventId(5),
  matchId: walkover.id,
  at: at(50),
  seq: 0,
  absent: 'away',
})

/* ------------------------------ The knockout ------------------------------ */

const knockout = '8c1f4e2a-6b3d-4a5e-9f70-2d8b1c4e6a93'
await send('createCompetition', {
  competitionId: knockout,
  name: 'Mata-mata do Dono',
  format: 'society',
  groupId,
  venueId: 'venue-aterro',
  playersPerTeam: 5,
  startsAt: '2026-12-20T09:00',
  endsAt: '2026-12-20T18:00',
  matchMinutes: 20,
  restMinutes: 5,
  preset: 'knockout',
  timeZone: 'America/Sao_Paulo',
  stages: [
    {
      id: 'mata-mata',
      name: 'Mata-mata',
      kind: 'knockout',
      seeding: { kind: 'order' },
      walkover: { goals: 3 },
      tie: { legs: 1, level: 'penalties' },
      final: { legs: 1, level: 'penalties' },
      thirdPlace: false,
      entries: [{ kind: 'registered' }],
    },
  ],
  teams: [
    '3e5a7c91-0b2d-4f68-a1c3-5e7f9b2d4a60',
    '4f6b8da2-1c3e-4a79-b2d4-6f8a0c3e5b71',
    '5a7c9eb3-2d4f-4b8a-83e5-7a9b1d4f6c82',
    '6b8dafc4-3e5a-4c9b-94f6-8bac2e5a7d93',
  ].map((teamId, index) => ({ teamId, name: `Chave ${String(index + 1)}` })),
  players: [],
})
const knockoutGames = (await rows('matches')).filter(
  (row) => row.context?.competitionId === knockout,
)
console.log(
  JSON.stringify({
    league,
    leagueGames: games.map((game) => game.id),
    knockout,
    knockoutGames: knockoutGames.map((game) => game.id),
  }),
)
