import {
  dayLine,
  emptyLineup,
  keepersOf,
  movePlayer,
  outsideTeamNeeds,
  paletteColours,
  arrangedPlan,
  placedBy,
  recordRotationRules,
  reinforcementsOf,
  repeatMatch,
  resolveNext,
  seatSharedKeepers,
  sharedPlayers,
  sideStart,
  squadOf,
  teamLine,
  teamPalette,
  withLoansMarked,
  withoutPlayers,
  withReinforcement,
  wornAgainst,
  type Bonds,
  type DayLineRow,
  type EntersRule,
  type LeavesRule,
  type NextChange,
  type NextLots,
  type NextMatch,
  type NextMatchPlan,
  type NextNeed,
  type NextNote,
  type NextPlan,
  type PreviewSide,
  type KeeperPick,
  type PlayerId,
  type RotationRules,
  type Session,
  type Side,
  type TeamId,
  type TeamLineRow,
  type TeamSheet,
} from '@repo/domain'
import { useMemo, useState } from 'react'
import { useIntl } from 'react-intl'
import { boardTeam, editTeams, newTeamId, planNextMatch } from '@/lib/data'
import { balanceRules } from '../../../../-shared/team-editor/suggest-teams'
import { type SessionPlay } from '../use-session-play'
import { withoutKeepers, type Squad } from '../../../../-shared/use-squad'

/*
 * Who plays the next match, live or entered later. The default differs on
 * purpose: live, what the day's rules ask for is preselected; entered later,
 * lineups are never guessed, so after a rotation the default is "no lineup"
 * (a wrong lineup silently credits the wrong people).
 *
 * What is said is overrides of the proposal, resolved again whenever the
 * facts change. Live (`shared`) they are the session's stored plan; entered
 * later, this form's state.
 */

export type Choice =
  | { kind: 'plan'; plan: NextPlan }
  /** While a match is being played: whoever wins it stays. */
  | { kind: 'winner' }
  | { kind: 'teams' }
  /** Colours only: just the score. */
  | { kind: 'bare' }
  /** Both sides as someone spelled them out, with none of the choices above behind them. */
  | { kind: 'sides' }

/** A team as a match is asked to start with it: none of its board's own fields. */
function sheetOf(team: TeamSheet): TeamSheet {
  return {
    id: team.id,
    ...(team.name === undefined ? {} : { name: team.name }),
    ...(team.colours === undefined ? {} : { colours: team.colours }),
    ...(team.avatar === undefined ? {} : { avatar: team.avatar }),
    lineup: team.lineup,
    ...(team.reinforcements === undefined ? {} : { reinforcements: team.reinforcements }),
  }
}

function choiceKey(choice: Choice): string {
  if (choice.kind !== 'plan') return choice.kind
  const { plan } = choice
  if (plan.kind === 'stays') return `stays:${plan.teamId}`
  if (plan.kind === 'repeat') return `repeat:${plan.matchId}`
  return plan.kind
}

export type MatchUpPair = { home: TeamSheet; away: TeamSheet; keepAsTeams: boolean }

/** What was said about the next match: every field overrides the proposal. */
export type MatchUpPlan = Omit<NextMatchPlan, 'sessionId'>

const noPlan: MatchUpPlan = {}

type EntrantOption = {
  teamId: TeamId
  /** Absent for the team made of the people with no team. */
  team?: TeamSheet
  free: number
  size: number
}

const nothingOwed: readonly NextNeed[] = []
const nothingSaid: readonly NextNote[] = []
const nothingChanges: readonly NextChange[] = []
const noLots: NextLots = {}

function without(plan: MatchUpPlan, ...keys: (keyof MatchUpPlan)[]): MatchUpPlan {
  function kept(key: keyof MatchUpPlan): boolean {
    return !keys.includes(key)
  }
  return {
    ...(plan.rule !== undefined && kept('rule') ? { rule: plan.rule } : {}),
    ...(plan.stays !== undefined && kept('stays') ? { stays: plan.stays } : {}),
    ...(plan.entering !== undefined && kept('entering') ? { entering: plan.entering } : {}),
    ...(plan.outside !== undefined && kept('outside') ? { outside: plan.outside } : {}),
    ...(plan.picks !== undefined && kept('picks') ? { picks: plan.picks } : {}),
    ...(plan.out !== undefined && kept('out') ? { out: plan.out } : {}),
    ...(plan.draw !== undefined && kept('draw') ? { draw: plan.draw } : {}),
    ...(plan.leaves !== undefined && kept('leaves') ? { leaves: plan.leaves } : {}),
    ...(plan.enters !== undefined && kept('enters') ? { enters: plan.enters } : {}),
    ...(plan.count !== undefined && kept('count') ? { count: plan.count } : {}),
    ...(plan.lineups !== undefined && kept('lineups') ? { lineups: plan.lineups } : {}),
    ...(plan.sides !== undefined && kept('sides') ? { sides: plan.sides } : {}),
  }
}

function ruleOf(plan: NextPlan): Pick<MatchUpPlan, 'rule' | 'stays'> | undefined {
  if (plan.kind === 'repeat') return undefined
  if (plan.kind === 'stays') return { rule: 'winnerStays', stays: plan.teamId }
  return { rule: plan.kind }
}

export function useMatchUp({
  session,
  play,
  squad: daySquad,
  bonds,
  mode,
  pickTeams = false,
  shared,
  rules = recordRotationRules,
}: {
  session: Session
  play: SessionPlay
  squad: Squad
  bonds: Bonds
  mode: 'live' | 'afterwards'
  /** Start on two teams picked by hand, where the teams are what is being asked. */
  pickTeams?: boolean
  /**
   * Live only: the session's stored plan (`useNextMatch`), read by the caller
   * so the forms that write a match down afterwards never read it.
   */
  shared?: { plan: NextMatchPlan | undefined }
  /** Live only: a match written down afterwards keeps the rules that never choose anyone. */
  rules?: RotationRules
}) {
  const intl = useIntl()
  const { teams, matches, eventsByMatch } = play
  /*
   * The day's shared goalkeepers play no part in who plays: they are on no
   * team and come in only as the keeper of a side (architecture.md 18).
   */
  const keepers = keepersOf(session)
  const squad = useMemo(() => withoutKeepers(daySquad, keepers), [daySquad, keepers])
  const [bareIds] = useState(() => [newTeamId(), newTeamId()] as const)
  const [ownOutsideId] = useState(newTeamId)
  const [local, setLocal] = useState<MatchUpPlan>({})
  const plan: MatchUpPlan = shared ? (shared.plan ?? noPlan) : local
  /* The id a team of the people outside takes is the plan's once someone asked for one. */
  const outsideTeamId = plan.outside ?? ownOutsideId
  function setPlan(next: MatchUpPlan): void {
    if (!shared) {
      setLocal(next)
      return
    }
    const asksOutside =
      next.entering?.includes(outsideTeamId) === true ||
      next.picks?.some((pick) => pick.teamId === outsideTeamId) === true
    void planNextMatch({
      sessionId: session.id,
      plan: asksOutside ? { ...next, outside: outsideTeamId } : without(next, 'outside'),
    })
  }
  /** A choice that is not a rule ("Escolher times", an older match, "So o placar"): this device's. */
  const [handKey, setHandKey] = useState<string>()
  const [pickedTeams, setPickedTeams] = useState<{ home?: TeamId; away?: TeamId }>({})

  const finished = useMemo(
    () =>
      matches
        .filter((match) => match.status === 'finished')
        .map((match) => ({ match, events: eventsByMatch.get(match.id) ?? [] })),
    [matches, eventsByMatch],
  )
  const live = useMemo(() => {
    const match = mode === 'live' ? matches.find((row) => row.status === 'live') : undefined
    return match ? { match, events: eventsByMatch.get(match.id) ?? [] } : undefined
  }, [mode, matches, eventsByMatch])
  const played = useMemo(() => (live ? [...finished, live] : finished), [finished, live])
  const last = played.at(-1)

  const rotation = useMemo(
    () => ({
      players: squad.pool,
      teams,
      played,
      playersPerTeam: session.playersPerTeam,
      rules,
      goalKept: squad.goalKept === true,
      balance: balanceRules(bonds, squad.poolIds, 1),
      /* A match written afterwards never makes a team up. */
      ...(mode === 'live' ? { outsideTeamId } : {}),
    }),
    [squad, teams, played, session.playersPerTeam, rules, bonds, mode, outsideTeamId, keepers],
  )

  /* While a match is being played it is resolved for every result, so one side may be "whoever wins". */
  const resolved = useMemo(
    () =>
      resolveNext(
        { ...plan, sessionId: session.id },
        { ...rotation, played: finished, ...(live ? { live } : {}) },
      ),
    [plan, session.id, rotation, finished, live],
  )
  const proposals = useMemo<NextMatch[]>(() => resolved?.proposals ?? [], [resolved])

  const repeats = useMemo(() => {
    const present = new Set(squad.poolIds)
    return played.slice(0, -1).flatMap(({ match, events }, index) => {
      const proposal = repeatMatch(match, events, present)
      const people = proposal
        ? squadOf(proposal.home.lineup).length + squadOf(proposal.away.lineup).length
        : 0
      return proposal && people > 0 ? [{ proposal, number: index + 1 }] : []
    })
  }, [played, squad.poolIds])

  const filledTeams = useMemo(
    () => teams.filter((team) => squadOf(team.lineup).length > 0),
    [teams],
  )

  const byHand = plan.sides !== undefined && handKey === undefined
  const options = useMemo(() => {
    const list: { key: string; choice: Choice; number?: number }[] = []
    for (const proposal of proposals) {
      if (live && proposal.plan.kind === 'stays') {
        /* Before the whistle nobody knows who stays: one chip, whoever wins. */
        if (!list.some((row) => row.key === 'winner')) {
          list.push({ key: 'winner', choice: { kind: 'winner' } })
        }
        continue
      }
      list.push({
        key: choiceKey({ kind: 'plan', plan: proposal.plan }),
        choice: { kind: 'plan', plan: proposal.plan },
      })
    }
    if (filledTeams.length >= 2) list.push({ key: 'teams', choice: { kind: 'teams' } })
    for (const { proposal, number } of repeats) {
      list.push({
        key: choiceKey({ kind: 'plan', plan: proposal.plan }),
        choice: { kind: 'plan', plan: proposal.plan },
        number,
      })
    }
    list.push({ key: 'bare', choice: { kind: 'bare' } })
    if (byHand) list.push({ key: 'sides', choice: { kind: 'sides' } })
    return list
  }, [proposals, repeats, filledTeams.length, byHand, live])

  const defaultKey = useMemo(() => {
    const first = options[0]?.key ?? 'bare'
    if (pickTeams && filledTeams.length >= 2) return 'teams'
    if (!last) return filledTeams.length >= 2 ? 'teams' : 'bare'
    const home = sideStart(last.match, last.events, 'home')
    const away = sideStart(last.match, last.events, 'away')
    const lineups = [...(home ? squadOf(home.lineup) : []), ...(away ? squadOf(away.lineup) : [])]
    if (lineups.length === 0) return 'bare'
    if (mode === 'live') return first
    const everyonePlayed = proposals[0]?.plan.kind === 'rematch'
    return everyonePlayed ? first : 'bare'
  }, [options, proposals, last, mode, filledTeams.length, pickTeams])

  const ruleKey = useMemo(() => {
    if (plan.rule === undefined && plan.stays === undefined) return undefined
    const asked = resolved?.chosen
    if (!asked) return undefined
    if (live && asked.plan.kind === 'stays') return 'winner'
    return choiceKey({ kind: 'plan', plan: asked.plan })
  }, [resolved, plan.rule, plan.stays, live])

  const selected =
    options.find(
      (option) =>
        option.key ===
        (plan.sides ? (handKey ?? 'sides') : shared ? ruleKey : (handKey ?? ruleKey)),
    ) ??
    options.find((option) => option.key === defaultKey) ??
    options.at(-1)

  function teamsPicked(asked: { home?: TeamId; away?: TeamId }) {
    const home = filledTeams.find((team) => team.id === asked.home) ?? filledTeams[0]
    const away =
      filledTeams.find((team) => team.id === asked.away && team.id !== home?.id) ??
      filledTeams.find((team) => team.id !== home?.id)
    return { home, away }
  }
  const picks = teamsPicked(pickedTeams)

  function pairOf(choice: Choice, picks: ReturnType<typeof teamsPicked>): MatchUpPair {
    if (choice.kind === 'winner') {
      /* As if it ended now: whoever leads stays. Only a picture until the whistle. */
      const leading = proposals.find((proposal) => proposal.plan.kind === 'stays')
      if (leading) {
        return { home: leading.home, away: leading.away, keepAsTeams: leading.keepAsTeams }
      }
    }
    if (choice.kind === 'plan') {
      const key = choiceKey(choice)
      const match = [...proposals, ...repeats.map((repeat) => repeat.proposal)].find(
        (proposal) => choiceKey({ kind: 'plan', plan: proposal.plan }) === key,
      )
      if (match) return { home: match.home, away: match.away, keepAsTeams: match.keepAsTeams }
    }
    if (choice.kind === 'teams' && picks.home && picks.away) {
      /*
       * Who left is out, unless the day is being written up with nobody marked
       * present. A reforco for the day plays with their team, listed or not.
       */
      const lending = new Set([...reinforcementsOf(picks.home), ...reinforcementsOf(picks.away)])
      const gone =
        squad.poolIds.length === 0
          ? new Set<never>()
          : new Set(
              [...squadOf(picks.home.lineup), ...squadOf(picks.away.lineup)].filter(
                (id) => squad.byId.get(id)?.available !== true && !lending.has(id),
              ),
            )
      const home = withoutPlayers(picks.home.lineup, gone)
      const away = withoutPlayers(picks.away.lineup, gone)
      /* A shared goalkeeper plays this one for the first side. */
      const both = new Set(sharedPlayers(home, away))
      /* Against a team in the same shirt, the visitors wear an alternative of theirs. */
      const awayColours = wornAgainst(picks.away.colours, picks.home.colours)
      return {
        home: { ...sheetOf(picks.home), lineup: home },
        away: {
          ...sheetOf(picks.away),
          ...(awayColours === undefined ? {} : { colours: awayColours }),
          lineup: both.size === 0 ? away : withoutPlayers(away, both),
        },
        keepAsTeams: false,
      }
    }
    const lastHome = last && sideStart(last.match, last.events, 'home')
    const lastAway = last && sideStart(last.match, last.events, 'away')
    function bare(from: TeamSheet | undefined, id: TeamId, place: 0 | 1): TeamSheet {
      /* The team's colours now, not what it wore in an earlier match. */
      const team = teams.find((row) => row.id === (from?.id ?? id))
      const entry = teamPalette[place]
      const colours = team ? team.colours : (from?.colours ?? paletteColours(entry))
      /* A team with no name keeps having none; a new one is named after its shirt. */
      const name =
        from === undefined ? intl.formatMessage({ id: `colour.${entry.name}` }) : from.name
      return {
        id: from?.id ?? id,
        ...(colours === undefined ? {} : { colours }),
        ...(team?.avatar === undefined ? {} : { avatar: team.avatar }),
        ...(name === undefined ? {} : { name }),
        lineup: emptyLineup(session.playersPerTeam),
      }
    }
    return {
      home: bare(lastHome ?? teams[0], bareIds[0], 0),
      away: bare(lastAway ?? teams[1], bareIds[1], 1),
      keepAsTeams: false,
    }
  }
  const proposed = pairOf(selected?.choice ?? { kind: 'bare' }, picks)

  /*
   * Whoever is on a side without being of its board team is marked as a
   * reforco of this match, however the side was put together.
   */
  const { home: ruledHome, away: ruledAway, keepAsTeams } = plan.sides ?? proposed
  const seatsNobody = plan.sides === undefined && selected?.choice.kind === 'bare'
  /*
   * A shared goalkeeper named for a side, by a swap or a move in Posicoes,
   * keeps its goal; then whoever sides spelled out by hand have in goal.
   */
  const keepersNamed = useMemo((): KeeperPick => {
    const listed = new Set(keepers)
    const named: KeeperPick = {}
    for (const pick of plan.picks ?? []) {
      if (!listed.has(pick.playerId)) continue
      if (pick.teamId === ruledHome.id && named.home === undefined) named.home = pick.playerId
      else if (pick.teamId === ruledAway.id && named.away === undefined) named.away = pick.playerId
    }
    if (plan.sides) {
      const home = plan.sides.home.lineup.slots[0] ?? null
      const away = plan.sides.away.lineup.slots[0] ?? null
      const taken = new Set([named.home, named.away])
      if (named.home === undefined && home !== null && listed.has(home) && !taken.has(home)) {
        named.home = home
      }
      if (named.away === undefined && away !== null && listed.has(away) && !taken.has(away)) {
        named.away = away
      }
    }
    return named
  }, [plan.picks, plan.sides, keepers, ruledHome.id, ruledAway.id])
  /* Where people were placed by hand stands over whoever the rules pick. */
  const homeSheet = plan.sides ? ruledHome : placedBy(plan, ruledHome)
  const awaySheet = plan.sides ? ruledAway : placedBy(plan, ruledAway)
  const pair = useMemo<MatchUpPair & { keeperPick: KeeperPick }>(() => {
    /*
     * One person never plays for both sides of one match, though the board may
     * have them in two teams (owner, 2026-12-11): whatever made the pair (a
     * rule, a stored plan from before a board edit, a hand), the home side
     * keeps them, as the rules do.
     */
    const both = new Set(sharedPlayers(homeSheet.lineup, awaySheet.lineup))
    const away =
      both.size === 0 ? awaySheet : { ...awaySheet, lineup: withoutPlayers(awaySheet.lineup, both) }
    const marked = {
      home: withLoansMarked(homeSheet, teams, keepAsTeams),
      away: withLoansMarked(away, teams, keepAsTeams),
    }
    /* Only the score: nobody is seated for it. */
    if (keepers.length === 0 || seatsNobody) return { ...marked, keepAsTeams, keeperPick: {} }
    const seated = seatSharedKeepers({
      ...marked,
      keepers,
      played,
      named: keepersNamed,
      staysWithTeam: true,
      ownKeeper: (id) => squad.byId.get(id)?.position === 'goalkeeper',
    })
    return { home: seated.home, away: seated.away, keepAsTeams, keeperPick: seated.pick }
  }, [homeSheet, awaySheet, keepAsTeams, teams, keepers, seatsNobody, played, keepersNamed, squad])

  /*
   * While a match is being played, "winner stays" has a side nobody knows yet
   * and places that wait for whoever loses.
   */
  const preview = live && !plan.sides && selected?.choice.kind === 'winner' ? resolved : undefined
  const shown = useMemo<Record<Side, PreviewSide>>(
    () =>
      preview && !preview.settled
        ? { home: preview.home, away: preview.away }
        : {
            home: { kind: 'team', sheet: pair.home, open: 0 },
            away: { kind: 'team', sheet: pair.away, open: 0 },
          },
    [preview, pair],
  )
  function sheetAt(side: Side): TeamSheet | undefined {
    const there = shown[side]
    return there.kind === 'team' ? there.sheet : undefined
  }

  const bare = selected?.choice.kind === 'bare'
  /* A choice of this device and both sides by hand owe nothing and can always start. */
  const follows =
    mode === 'live' &&
    resolved !== undefined &&
    !resolved.byHand &&
    (selected?.choice.kind === 'winner' ||
      (selected?.choice.kind === 'plan' && selected.choice.plan.kind !== 'repeat'))
  /* A side with a shared goalkeeper in goal owes no goalkeeper. */
  const needs = useMemo(
    () =>
      follows
        ? resolved.needs.filter(
            (need) => need.kind !== 'keeper' || pair.keeperPick[need.side] === undefined,
          )
        : nothingOwed,
    [follows, resolved, pair.keeperPick],
  )
  const notes = follows ? resolved.notes : nothingSaid
  const changes = follows && shown.home.kind === 'team' ? resolved.changes : nothingChanges
  const startable = follows ? resolved.startable : live === undefined
  const criteria = { leaves: plan.leaves ?? rules.leaves, enters: plan.enters ?? rules.enters }

  const line = useMemo<DayLineRow[]>(() => {
    if (mode !== 'live') return []
    const sides = (['home', 'away'] as const).map((side) => {
      const there = shown[side]
      if (there.kind !== 'team') {
        return { id: there.of[0].id, lineup: emptyLineup(session.playersPerTeam) }
      }
      /* Someone listed to come in is in the next match as it stands, though a place is still owed. */
      const queued = changes.flatMap((change) => (change.side === side ? change.queued : []))
      return queued.length === 0
        ? there.sheet
        : {
            ...there.sheet,
            lineup: { ...there.sheet.lineup, bench: [...there.sheet.lineup.bench, ...queued] },
          }
    })
    const [home, away] = sides
    return dayLine({
      ...rotation,
      played: finished,
      ...(live ? { live } : {}),
      ...(bare || !home || !away ? {} : { next: { home, away } }),
    })
  }, [mode, rotation, finished, live, bare, shown, changes, session.playersPerTeam])

  const entry = useMemo(() => {
    const none = { sides: [] as Side[], options: [] as EntrantOption[] }
    const chosen = selected?.choice
    if (mode !== 'live' || plan.sides || !last) return none
    if (chosen?.kind !== 'plan' && chosen?.kind !== 'winner') return none
    const sides: Side[] =
      chosen.kind === 'winner'
        ? (['home', 'away'] as const).filter((side) => shown[side].kind === 'team')
        : chosen.plan.kind === 'bothOut'
          ? ['home', 'away']
          : chosen.plan.kind === 'stays'
            ? [pair.home.id === chosen.plan.teamId ? 'away' : 'home']
            : []
    if (sides.length === 0) return none
    const justPlayed = new Set([last.match.homeTeamId, last.match.awayTeamId])
    const rows: TeamLineRow[] = teamLine({
      ...rotation,
      played: finished,
      ...(live ? { live } : {}),
    })
    const list: EntrantOption[] = rows
      .filter((row) => !justPlayed.has(row.team.id) && row.free.length > 0)
      .map((row) => ({
        teamId: row.team.id,
        team: row.team,
        free: row.free.length,
        size: row.size,
      }))
    const teamless = line.filter(
      (row) =>
        row.teamId === undefined && (row.standing.where === 'outside' || row.lentTo !== undefined),
    ).length
    const onBoard = teams.some((team) => team.id === outsideTeamId)
    if (
      !onBoard &&
      !justPlayed.has(outsideTeamId) &&
      teamless >= outsideTeamNeeds(session.playersPerTeam)
    ) {
      list.push({ teamId: outsideTeamId, free: teamless, size: session.playersPerTeam })
    }
    return { sides, options: list }
  }, [
    mode,
    plan.sides,
    selected,
    last,
    pair.home.id,
    shown,
    rotation,
    finished,
    live,
    line,
    teams,
    outsideTeamId,
    session,
  ])

  /**
   * An edit of the sides from Posicoes. While the next match is being
   * prepared live it is read as the plan's own words (`arrangedPlan`), so the
   * rules keep choosing around it; a match written down afterwards, or what
   * those words cannot say, keeps both sides as edited.
   */
  function adjust([home, away]: readonly TeamSheet[]): void {
    if (!home || !away) return
    /* Picks and rests are read by the rules' own proposals; an older match or two teams picked here are not. */
    const readsPicks =
      selected?.choice.kind === 'winner' ||
      (selected?.choice.kind === 'plan' && selected.choice.plan.kind !== 'repeat')
    const arranged =
      mode === 'live' ? arrangedPlan(plan, pair, { home, away }, readsPicks) : undefined
    setPlan(arranged ?? { ...plan, sides: { home, away, keepAsTeams: pair.keepAsTeams } })
  }

  function byHandWith(
    joining: { side: Side; playerId: PlayerId } | undefined,
    leaving: PlayerId[],
  ): void {
    const gone = new Set([...leaving, ...(joining ? [joining.playerId] : [])])
    const sides = {
      home: { ...pair.home, lineup: withoutPlayers(pair.home.lineup, gone) },
      away: { ...pair.away, lineup: withoutPlayers(pair.away.lineup, gone) },
    }
    if (joining) {
      sides[joining.side] = {
        ...sides[joining.side],
        lineup: withReinforcement(sides[joining.side], joining.playerId).lineup,
      }
    }
    setPlan({ ...plan, sides: { ...sides, keepAsTeams: pair.keepAsTeams } })
  }

  function fill(side: Side, playerId: PlayerId, replacing?: PlayerId): void {
    if (plan.sides) {
      byHandWith({ side, playerId }, replacing === undefined ? [] : [replacing])
      return
    }
    const out = [
      ...(plan.out ?? []).filter((id) => id !== playerId),
      ...(replacing === undefined ? [] : [replacing]),
    ]
    setPlan({
      ...without(plan, 'out'),
      picks: [
        ...(plan.picks ?? []).filter(
          (pick) => pick.playerId !== playerId && pick.playerId !== replacing,
        ),
        { teamId: (sheetAt(side) ?? pair[side]).id, playerId },
      ],
      ...(out.length === 0 ? {} : { out }),
    })
  }

  function sitOut(playerId: PlayerId): void {
    if (plan.sides) {
      byHandWith(undefined, [playerId])
      return
    }
    setPlan({
      ...plan,
      picks: (plan.picks ?? []).filter((pick) => pick.playerId !== playerId),
      out: [...(plan.out ?? []).filter((id) => id !== playerId), playerId],
    })
  }

  /** The rules decide again. */
  function release(playerId: PlayerId): void {
    setPlan({
      ...plan,
      picks: (plan.picks ?? []).filter((pick) => pick.playerId !== playerId),
      out: (plan.out ?? []).filter((id) => id !== playerId),
    })
  }

  const named = new Set((plan.picks ?? []).map((pick) => pick.playerId))
  const resting = new Set(plan.out ?? [])

  /**
   * The side someone outside goes to with one tap: the one with a place free,
   * else the one that owes a place. `undefined` with both or neither: the
   * screen asks which.
   */
  function sideFor(): Side | undefined {
    const open = (['home', 'away'] as const).filter((side) => {
      const sheet = sheetAt(side)
      return (
        sheet !== undefined && squadOf(sheet.lineup).length > 0 && sheet.lineup.slots.includes(null)
      )
    })
    if (open.length === 1) return open[0]
    if (open.length > 1) return undefined
    const owing = needs.flatMap((need) => (need.kind === 'leaves' ? [need.side] : []))
    return owing.length === 1 ? owing[0] : undefined
  }

  /**
   * Told to rest while a criterion brings in everyone who fits: back outside
   * is enough. With a count asked for, they are named instead, or the
   * criterion could leave them out again.
   */
  function onlyRests(playerId: PlayerId): boolean {
    return (
      resting.has(playerId) &&
      criteria.enters !== 'byHand' &&
      plan.count === undefined &&
      !plan.sides
    )
  }

  /** False when the screen must ask which side first. */
  function comeIn(playerId: PlayerId, side?: Side): boolean {
    if (side === undefined && onlyRests(playerId)) {
      release(playerId)
      return true
    }
    const target = side ?? sideFor()
    if (target === undefined) return false
    fill(target, playerId)
    return true
  }

  /** A place on the pitch is not a rule's to give, so the match becomes both sides by hand. */
  function intoGoal(side: Side, playerId: PlayerId): void {
    const { lineup } = pair[side]
    const at = lineup.slots.indexOf(playerId)
    const inGoal = lineup.slots[0] ?? null
    const slots = lineup.slots.map((id, index) =>
      index === 0 ? playerId : index === at ? inGoal : id,
    )
    const bench =
      at === -1
        ? [...lineup.bench.filter((id) => id !== playerId), ...(inGoal === null ? [] : [inGoal])]
        : lineup.bench
    const changed = { ...pair[side], lineup: { ...lineup, slots, bench } }
    setPlan({
      ...plan,
      sides: {
        home: side === 'home' ? changed : pair.home,
        away: side === 'away' ? changed : pair.away,
        keepAsTeams: pair.keepAsTeams,
      },
    })
  }

  return {
    options,
    selected,
    choose(key: string) {
      const option = options.find((row) => row.key === key)
      if (!option) return
      const rule =
        option.choice.kind === 'winner'
          ? { rule: 'winnerStays' as const }
          : option.choice.kind === 'plan'
            ? ruleOf(option.choice.plan)
            : undefined
      if (rule) {
        setHandKey(undefined)
        setPlan({ ...without(plan, 'sides', 'rule', 'stays', 'entering'), ...rule })
        return
      }
      setHandKey(key)
      /*
       * Shared, a choice that is not a rule is stored as the two sides it
       * makes, so everyone sees the same match; in a form it stays a choice.
       */
      const sides = shared ? pairOf(option.choice, picks) : undefined
      setPlan({ ...without(plan, 'sides', 'rule', 'stays'), ...(sides ? { sides } : {}) })
    },
    teams: filledTeams,
    picks,
    pickTeams(next: { home?: TeamId; away?: TeamId }) {
      setPickedTeams(next)
      const sides = shared ? pairOf({ kind: 'teams' }, teamsPicked(next)) : undefined
      setPlan({ ...without(plan, 'sides'), ...(sides ? { sides } : {}) })
    },
    pair,
    /** The day's shared goalkeepers, and which keeps each goal of this match. */
    keepers: { list: keepers, pick: pair.keeperPick },
    /** The shared goalkeepers change goals, for this match only. */
    swapKeepers() {
      const { home, away } = pair.keeperPick
      if (home === undefined && away === undefined) return
      const listed = new Set(keepers)
      const others = (plan.picks ?? []).filter((pick) => !listed.has(pick.playerId))
      setPlan({
        ...plan,
        picks: [
          ...others,
          ...(away === undefined ? [] : [{ teamId: pair.home.id, playerId: away }]),
          ...(home === undefined ? [] : [{ teamId: pair.away.id, playerId: home }]),
        ],
      })
    },
    /**
     * Both sides as they are shown: while a match is being played one may be
     * "whoever wins", and the other may have places that wait for the losers.
     */
    shown,
    sheetAt,
    /** A match is being played: the next one is only being prepared. */
    preparing: live !== undefined,
    adjust,
    /** Who sat out the last match and who played it, to show what changes. */
    last,
    /** Who plays next and the people outside, in the order they come in. */
    line,
    entry,
    session,
    rules,
    needs,
    notes,
    /** While a match is being played by the rules: what ending it level would do. */
    ifDraw: follows ? resolved.ifDraw : undefined,
    /** Who leaves and who comes in, by shirt: the "Sai" and "Entra" rows. */
    changes,
    undecided: needs.some((need) => need.kind === 'stays'),
    /** Always true for a choice that follows no rule. */
    startable,
    touched:
      plan.sides !== undefined ||
      (shared !== undefined && (plan.rule !== undefined || plan.stays !== undefined)) ||
      (plan.picks?.length ?? 0) > 0 ||
      (plan.out?.length ?? 0) > 0 ||
      (plan.entering?.length ?? 0) > 0 ||
      (plan.draw ?? 0) > 0 ||
      plan.leaves !== undefined ||
      plan.enters !== undefined ||
      plan.count !== undefined,
    fill,
    sitOut,
    release,
    leave: sitOut,
    comeIn,
    /** Whether `comeIn` needs no question: one tap on someone outside is enough. */
    entersAtOnce(playerId: PlayerId): boolean {
      return onlyRests(playerId) || sideFor() !== undefined
    },
    intoGoal,
    /**
     * A tap on a name under "Sai". Someone whose whole team leaves plays on
     * for the side that has room. False when the screen must ask which side.
     */
    putBack(playerId: PlayerId): boolean {
      if (resting.has(playerId)) {
        release(playerId)
        return true
      }
      const change = changes.find((row) => row.out.includes(playerId))
      if (change?.side === undefined) return comeIn(playerId)
      fill(change.side, playerId)
      return true
    },
    /** A tap on a name under "Entra": back outside, for this match. */
    sendBack(playerId: PlayerId) {
      if (named.has(playerId)) release(playerId)
      else sitOut(playerId)
    },
    criteria,
    lots: follows ? resolved.lots : noLots,
    /** How many of the people outside the criterion brings in, and how many it could. */
    entering: follows ? resolved.entering : undefined,
    /** For this match only. The day's own criterion is stored as nothing. */
    setLeaves(rule: LeavesRule) {
      setPlan({ ...without(plan, 'leaves'), ...(rule === rules.leaves ? {} : { leaves: rule }) })
    },
    setEnters(rule: EntersRule) {
      setPlan({ ...without(plan, 'enters'), ...(rule === rules.enters ? {} : { enters: rule }) })
    },
    /** As many as fit is stored as nothing. */
    setCount(count: number) {
      const most = resolved?.entering?.most
      setPlan({
        ...without(plan, 'count'),
        ...(most !== undefined && count >= most ? {} : { count: Math.max(0, count) }),
      })
    },
    /** "Sortear de novo": other people by the same draw, the same on every device. */
    drawAgain() {
      setPlan({ ...plan, draw: ((plan.draw ?? 0) + 1) % 100 })
    },
    /**
     * A draw's answer: the team that stays, or a coin. The coin is tossed
     * here and stored as the team it picked, so every device shows the same.
     */
    decideDraw(answer: TeamId | 'coin') {
      const between = needs.flatMap((need) => (need.kind === 'stays' ? [...need.between] : []))
      const stays = answer === 'coin' ? between[Math.random() < 0.5 ? 0 : 1] : answer
      if (stays === undefined) return
      setHandKey(undefined)
      setPlan({
        ...without(plan, 'sides', 'rule', 'stays', 'entering'),
        rule: 'winnerStays',
        stays,
      })
    },
    named,
    resting,
    /** The teams on the board: only one of them can keep a borrowed player. */
    boardTeamIds: new Set(teams.map((team) => team.id)),
    enter(side: Side, teamId: TeamId) {
      const chosen = selected?.choice
      if (chosen?.kind !== 'plan' && chosen?.kind !== 'winner') return
      if (chosen.kind === 'plan' && chosen.plan.kind === 'bothOut') {
        const other = pair[side === 'home' ? 'away' : 'home'].id
        setPlan({ ...plan, entering: side === 'home' ? [teamId, other] : [other, teamId] })
      } else {
        setPlan({ ...plan, entering: [teamId] })
      }
    },
    reset() {
      setHandKey(undefined)
      setPlan(noPlan)
    },
    /** "Fica no time": a borrowed player becomes one of the team, as a move on the board. */
    keepInTeam(playerId: PlayerId, teamId: TeamId) {
      const before = teams.map(boardTeam)
      const team = before.find((row) => row.id === teamId)
      if (!team) return
      const from = before.find((row) => row.id !== teamId && squadOf(row.lineup).includes(playerId))
      const after = movePlayer(
        before,
        { playerId, teamId: from?.id ?? null },
        { kind: 'team', teamId },
      )
      void editTeams({
        sessionId: session.id,
        before,
        after,
      })
    },
  }
}

export type MatchUp = ReturnType<typeof useMatchUp>
