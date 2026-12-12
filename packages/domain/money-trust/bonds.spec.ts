import { describe, expect, it } from 'vitest'
import {
  Attendance,
  Match,
  bondsWithOpenDays,
  pairKey,
  type OpenDays,
  PlayerId,
  type ServedPair,
  SessionId,
} from '@repo/domain'

/*
 * What organizers declared about a pair is trust data: told to whom may see
 * ties and nobody else, on the screen as on the server. Tonight's games join
 * the served bonds of the finished days on the device (`useGroupBonds`).
 */

const ana = PlayerId.parse('ana')
const bia = PlayerId.parse('bia')
const caio = PlayerId.parse('caio')
const dan = PlayerId.parse('dan')
const eli = PlayerId.parse('eli')
const fil = PlayerId.parse('fil')
const tonight = SessionId.parse('tonight')

function game(id: string, status: Match['status'], home: string[], away: string[]): Match {
  function side(players: string[]) {
    return { lineup: { formation: [players.length - 1], slots: players, bench: [] } }
  }
  return Match.parse({
    id,
    context: { kind: 'session', sessionId: tonight, sides: { home: side(home), away: side(away) } },
    homeTeamId: 't-home',
    awayTeamId: 't-away',
    status,
  })
}

function here(playerId: string): Attendance {
  return Attendance.parse({
    id: `a-${playerId}`,
    sessionId: tonight,
    playerId,
    answer: 'in',
    answeredAt: '2026-12-11T12:00:00.000Z',
    present: true,
  })
}

const none: OpenDays = {
  matches: [],
  eventsByMatch: new Map(),
  attendances: [],
  finishedSessionIds: new Set(),
}

/* Ana and Bia played once together on a finished day; Ana and Caio only a tie between them. */
const served: ServedPair[] = [
  { a: ana, b: bia, teammateMatches: 1, sessionsTogether: 1, invited: false, vouched: false },
  {
    a: ana,
    b: caio,
    teammateMatches: 0,
    sessionsTogether: 0,
    invited: false,
    vouched: false,
    tie: 'apart',
  },
]

describe('the bonds a screen shows', () => {
  it('leaves every tie out for a reader who may not see ties, and a pair known by its tie alone', () => {
    const bonds = bondsWithOpenDays(served, none, undefined)
    expect(bonds.get(pairKey(ana, bia))?.tie).toBeUndefined()
    expect(bonds.has(pairKey(ana, caio))).toBe(false)
  })

  it("takes the group's ties as they stand now for a reader who sees them, never the served ones", () => {
    const bonds = bondsWithOpenDays(served, none, [{ a: bia, b: ana, kind: 'together' }])
    expect(bonds.get(pairKey(ana, bia))?.tie).toBe('together')
    /* The tie was taken away since the answer: gone with it. */
    expect(bonds.has(pairKey(ana, caio))).toBe(false)
  })

  it("adds tonight's finished games, never one being played, and presence only once the day is over", () => {
    const open: OpenDays = {
      matches: [
        game('m-1', 'finished', [ana, bia], [caio, 'dan']),
        game('m-2', 'live', [ana, caio], [bia, 'dan']),
      ],
      eventsByMatch: new Map(),
      attendances: [here(ana), here(bia), here(caio)],
      finishedSessionIds: new Set(),
    }
    const playing = bondsWithOpenDays(served, open, undefined)
    expect(playing.get(pairKey(ana, bia))).toMatchObject({
      teammateMatches: 2,
      sessionsTogether: 1,
    })
    expect(playing.has(pairKey(ana, caio))).toBe(false)
    const over = bondsWithOpenDays(
      served,
      { ...open, finishedSessionIds: new Set([tonight]) },
      undefined,
    )
    expect(over.get(pairKey(ana, bia))).toMatchObject({ teammateMatches: 2, sessionsTogether: 2 })
    expect(over.get(pairKey(ana, caio))).toMatchObject({ teammateMatches: 0, sessionsTogether: 1 })
  })

  it('counts whoever played a finished game as there, answered or not, once a day', () => {
    /* Dan, Eli and Fil never answered; the game being played says nothing about Fil. */
    const open: OpenDays = {
      matches: [
        game('m-1', 'finished', [ana, dan], [caio, eli]),
        game('m-2', 'finished', [ana, eli], [caio, dan]),
        game('m-3', 'live', [bia, fil], [dan, eli]),
      ],
      eventsByMatch: new Map(),
      attendances: [here(ana), here(bia)],
      finishedSessionIds: new Set([tonight]),
    }
    const over = bondsWithOpenDays([], open, undefined)
    expect(over.get(pairKey(ana, dan))).toMatchObject({ sessionsTogether: 1 })
    expect(over.get(pairKey(caio, dan))).toMatchObject({ sessionsTogether: 1 })
    expect(over.get(pairKey(ana, caio))).toMatchObject({ sessionsTogether: 1 })
    expect(over.get(pairKey(bia, dan))).toMatchObject({ teammateMatches: 0, sessionsTogether: 1 })
    expect(over.has(pairKey(bia, fil))).toBe(false)
    /* Before the day is over, nobody was "there" yet. */
    const playing = bondsWithOpenDays([], { ...open, finishedSessionIds: new Set() }, undefined)
    expect(playing.get(pairKey(ana, dan))).toMatchObject({
      teammateMatches: 1,
      sessionsTogether: 0,
    })
  })
})
