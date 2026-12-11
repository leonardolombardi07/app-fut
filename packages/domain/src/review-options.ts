import { type GroupId, type LocalDate, type PlayerId } from './ids'
import { type Standing } from './permissions'
import {
  aboutFacts,
  aboutKey,
  gameDayOf,
  reviewRefusal,
  sameAbout,
  sessionsTogether,
  type AboutFacts,
  type AboutHistory,
  type ReviewAbout,
  type ReviewRefusal,
} from './review'

/*
 * Whether a viewer may review a player, and what about (data-loading.md
 * section 15, `reviewOptions`): the review sheet's choices, by the rule the
 * API enforces (`reviewRefusal`), so the sheet never offers what a send
 * would refuse.
 */

/** Older peladas are rarely what someone means. */
export const recentPeladasOffered = 6

export type ReviewOptionsInput = {
  groupId: GroupId
  reviewer: { id: PlayerId; standing: Standing }
  player: { id: PlayerId; standing: Standing; minor: boolean }
  history: AboutHistory
  /** What the sheet was opened about: offered first. */
  prefill?: ReviewAbout
  /** What is in hand (the prefill, or what was chosen): its games or days are offered too. */
  anchor?: ReviewAbout
}

export type ReviewOptions = {
  /** Whether an overall impression may be sent: `null` when it may. */
  refusal: ReviewRefusal | null
  /** Every link the API would accept, in the order offered; `undefined` is an overall impression. */
  options: (ReviewAbout | undefined)[]
}

export function reviewOptionsOf(input: ReviewOptionsInput): ReviewOptions {
  const { groupId, history, anchor } = input
  /* A link's facts read every game of it: worked out once per link. */
  const facts = new Map<string, AboutFacts | null>()
  function refusal(about?: ReviewAbout): ReviewRefusal | null {
    let known: AboutFacts | null | undefined
    if (about !== undefined) {
      const key = aboutKey(about)
      if (!facts.has(key)) facts.set(key, aboutFacts(about, groupId, history))
      known = facts.get(key) ?? null
    }
    return reviewRefusal({
      reviewer: input.reviewer,
      player: input.player,
      sharedSessions: sessionsTogether(history.present, input.reviewer.id, input.player.id),
      ...(about === undefined ? {} : { about: known ?? null }),
    })
  }
  const options: (ReviewAbout | undefined)[] = []
  function add(about: ReviewAbout | undefined) {
    if (options.some((option) => sameAbout(option, about))) return
    if (refusal(about) !== null) return
    options.push(about)
  }
  const match =
    anchor?.kind === 'match' ? history.matches.find((row) => row.id === anchor.matchId) : undefined
  const sessionId =
    anchor?.kind === 'session'
      ? anchor.sessionId
      : match?.context.kind === 'session'
        ? match.context.sessionId
        : undefined
  const competitionId =
    anchor?.kind === 'competition' || anchor?.kind === 'day'
      ? anchor.competitionId
      : match?.context.kind === 'competition'
        ? match.context.competitionId
        : undefined

  add(input.prefill)
  add(undefined)
  const peladas = [...history.sessions]
    .filter((session) => session.status === 'finished')
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt) || b.id.localeCompare(a.id))
    .map((session): ReviewAbout => ({ kind: 'session', sessionId: session.id }))
    .filter((about) => refusal(about) === null)
    .slice(0, recentPeladasOffered)
  for (const about of peladas) add(about)
  if (sessionId !== undefined) {
    add({ kind: 'session', sessionId })
    /* In the order they kicked off, whatever order the rows came in. */
    const games = history.matches
      .filter((row) => row.context.kind === 'session' && row.context.sessionId === sessionId)
      .sort(
        (a, b) =>
          (a.startedAt ?? a.scheduledAt ?? '').localeCompare(b.startedAt ?? b.scheduledAt ?? '') ||
          a.id.localeCompare(b.id),
      )
    for (const row of games) add({ kind: 'match', matchId: row.id })
  }
  /* The latest championship first, whatever order the rows came in. */
  const competitions = [...history.competitions].sort(
    (a, b) => b.startsAt.localeCompare(a.startsAt) || a.id.localeCompare(b.id),
  )
  for (const competition of competitions) {
    if (competition.groupId !== groupId) continue
    add({ kind: 'competition', competitionId: competition.id })
    if (competition.id !== competitionId) continue
    const days = new Set<LocalDate>()
    for (const row of history.matches) {
      if (row.context.kind !== 'competition' || row.context.competitionId !== competition.id)
        continue
      if (row.status !== 'finished') continue
      const day = gameDayOf(row, competition.timeZone)
      if (day !== null) days.add(day)
    }
    for (const date of [...days].sort().reverse())
      add({ kind: 'day', competitionId: competition.id, date })
  }
  return { refusal: refusal(), options }
}
