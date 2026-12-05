import {
  chooseProposal,
  dayLine,
  emptyLineup,
  movePlayer,
  outcomeOf,
  outsideTeamNeeds,
  paletteColours,
  proposeNextMatches,
  reinforcementsOf,
  repeatMatch,
  scoreOf,
  sharedPlayers,
  sideStart,
  squadOf,
  streakOf,
  teamLine,
  teamPalette,
  withLoansMarked,
  withoutPlayers,
  withReinforcement,
  wornAgainst,
  type Bonds,
  type DayLineRow,
  type NextMatch,
  type NextPick,
  type NextPlan,
  type NextRule,
  type PlayerId,
  type Session,
  type Side,
  type TeamId,
  type TeamLineRow,
  type TeamSheet,
} from '@repo/domain'
import { useMemo, useState } from 'react'
import { useIntl } from 'react-intl'
import { boardTeam, editTeams, newTeamId } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'
import { balanceRules } from '../../../../-shared/team-editor/suggest-teams'
import { type SessionPlay } from '../use-session-play'
import { nameOf, type Squad } from '../../../../-shared/use-squad'

/*
 * Who plays the next match, for both starting one live and entering one later.
 * The proposals come from the domain. The default differs on purpose:
 *
 * - Live, the likeliest proposal is preselected: it is on screen and about to
 *   be true.
 * - Entered later, lineups are never guessed. After a rotation the default is
 *   "no lineup", because a wrong lineup silently credits the wrong people.
 *   `pickTeams` is the exception, for a form whose question is the teams: it
 *   starts on two teams picked by hand, their squads shown before saving.
 *
 * What the organizer says about the next match is a set of overrides of the
 * proposal (a rule, who stays, who comes in, picks, who sits out, or both
 * sides by hand), resolved again whenever the facts change.
 */

export type Choice =
  | { kind: 'plan'; plan: NextPlan }
  /** Two of the session's teams, picked by hand. */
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

export function choiceKey(choice: Choice): string {
  if (choice.kind !== 'plan') return choice.kind
  const { plan } = choice
  if (plan.kind === 'stays') return `stays:${plan.teamId}`
  if (plan.kind === 'repeat') return `repeat:${plan.matchId}`
  return plan.kind
}

export type MatchUpPair = { home: TeamSheet; away: TeamSheet; keepAsTeams: boolean }

/** What was said about the next match: every field overrides the proposal. */
export type MatchUpPlan = {
  rule?: NextRule
  /** After a draw, or against the rule: the team that stays. */
  stays?: TeamId
  /** The teams coming in, in order. */
  entering?: TeamId[]
  /** People named for a side beyond its own team, and people kept out of this match. */
  picks?: NextPick[]
  out?: PlayerId[]
  /** Both sides spelled out by hand: wins over everything above. */
  sides?: MatchUpPair
}

/** A team that can come in, as the panel lists it. */
export type EntrantOption = {
  teamId: TeamId
  /** Absent for the team made of the people with no team. */
  team?: TeamSheet
  free: number
  size: number
}

export type MatchUpHint =
  { kind: 'draw' } | { kind: 'streak'; team: TeamSheet; wins: number } | undefined

/** The plan with some of what was said taken back. */
function without(plan: MatchUpPlan, ...keys: (keyof MatchUpPlan)[]): MatchUpPlan {
  function kept(key: keyof MatchUpPlan): boolean {
    return !keys.includes(key)
  }
  return {
    ...(plan.rule !== undefined && kept('rule') ? { rule: plan.rule } : {}),
    ...(plan.stays !== undefined && kept('stays') ? { stays: plan.stays } : {}),
    ...(plan.entering !== undefined && kept('entering') ? { entering: plan.entering } : {}),
    ...(plan.picks !== undefined && kept('picks') ? { picks: plan.picks } : {}),
    ...(plan.out !== undefined && kept('out') ? { out: plan.out } : {}),
    ...(plan.sides !== undefined && kept('sides') ? { sides: plan.sides } : {}),
  }
}

/** The rule and the stayer a chip stands for. */
function ruleOf(plan: NextPlan): Pick<MatchUpPlan, 'rule' | 'stays'> | undefined {
  if (plan.kind === 'repeat') return undefined
  if (plan.kind === 'stays') return { rule: 'winnerStays', stays: plan.teamId }
  return { rule: plan.kind }
}

export function useMatchUp({
  session,
  play,
  squad,
  bonds,
  mode,
  pickTeams = false,
}: {
  session: Session
  play: SessionPlay
  squad: Squad
  bonds: Bonds
  mode: 'live' | 'afterwards'
  /** Start on two teams picked by hand, where the teams are what is being asked. */
  pickTeams?: boolean
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { teams, matches, eventsByMatch } = play
  const [bareIds] = useState(() => [newTeamId(), newTeamId()] as const)
  const [outsideTeamId] = useState(newTeamId)
  const [plan, setPlan] = useState<MatchUpPlan>({})
  /** A choice that is not a rule ("Escolher times", an older match, "Só o placar"): this device's. */
  const [handKey, setHandKey] = useState<string>()
  const [pickedTeams, setPickedTeams] = useState<{ home?: TeamId; away?: TeamId }>({})

  const played = useMemo(
    () =>
      matches
        .filter((match) => match.status === 'finished')
        .map((match) => ({ match, events: eventsByMatch.get(match.id) ?? [] })),
    [matches, eventsByMatch],
  )
  const last = played.at(-1)

  const rotation = useMemo(
    () => ({
      players: squad.pool,
      teams,
      played,
      playersPerTeam: session.playersPerTeam,
      balance: balanceRules(bonds, squad.poolIds, 'mixed'),
      /* A match written afterwards never makes a team up. */
      ...(mode === 'live' ? { outsideTeamId } : {}),
    }),
    [squad, teams, played, session.playersPerTeam, bonds, mode, outsideTeamId],
  )

  const proposals = useMemo<NextMatch[]>(
    () =>
      proposeNextMatches(rotation, {
        ...(plan.entering === undefined ? {} : { entering: plan.entering }),
        ...(plan.picks === undefined ? {} : { picks: plan.picks }),
        ...(plan.out === undefined ? {} : { out: plan.out }),
      }),
    [rotation, plan.entering, plan.picks, plan.out],
  )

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
    const list: { key: string; choice: Choice; number?: number }[] = proposals.map((proposal) => ({
      key: choiceKey({ kind: 'plan', plan: proposal.plan }),
      choice: { kind: 'plan', plan: proposal.plan },
    }))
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
  }, [proposals, repeats, filledTeams.length, byHand])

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

  /** The chip the stored rule stands for, while the proposals still have it. */
  const ruleKey = useMemo(() => {
    if (plan.rule === undefined && plan.stays === undefined) return undefined
    const asked = chooseProposal(proposals, plan)
    return asked ? choiceKey({ kind: 'plan', plan: asked.plan }) : undefined
  }, [proposals, plan])

  const selected =
    options.find((option) => option.key === (byHand ? 'sides' : (handKey ?? ruleKey))) ??
    options.find((option) => option.key === defaultKey) ??
    options.at(-1)

  const picks = useMemo(() => {
    const home = filledTeams.find((team) => team.id === pickedTeams.home) ?? filledTeams[0]
    const away =
      filledTeams.find((team) => team.id === pickedTeams.away && team.id !== home?.id) ??
      filledTeams.find((team) => team.id !== home?.id)
    return { home, away }
  }, [filledTeams, pickedTeams])

  const proposed = useMemo<MatchUpPair>(() => {
    const choice = selected?.choice ?? { kind: 'bare' as const }
    if (choice.kind === 'plan') {
      const key = choiceKey(choice)
      const match = [...proposals, ...repeats.map((repeat) => repeat.proposal)].find(
        (proposal) => choiceKey({ kind: 'plan', plan: proposal.plan }) === key,
      )
      if (match) return match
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
  }, [selected, proposals, repeats, picks, squad, last, teams, bareIds, intl, session])

  /*
   * Whoever is on a side without being of its board team is marked as a
   * reforco of this match, however the side was put together.
   */
  const pair = useMemo<MatchUpPair>(() => {
    const { home, away, keepAsTeams } = plan.sides ?? proposed
    return {
      home: withLoansMarked(home, teams, keepAsTeams),
      away: withLoansMarked(away, teams, keepAsTeams),
      keepAsTeams,
    }
  }, [plan.sides, proposed, teams])

  const bare = selected?.choice.kind === 'bare'
  const line = useMemo<DayLineRow[]>(
    () => (mode === 'live' ? dayLine({ ...rotation, ...(bare ? {} : { next: pair }) }) : []),
    [mode, rotation, bare, pair],
  )

  /** Which sides may change team, and the teams that can come in. */
  const entry = useMemo(() => {
    const none = { sides: [] as Side[], options: [] as EntrantOption[] }
    const chosen = selected?.choice
    if (mode !== 'live' || byHand || chosen?.kind !== 'plan' || !last) return none
    const sides: Side[] =
      chosen.plan.kind === 'bothOut'
        ? ['home', 'away']
        : chosen.plan.kind === 'stays'
          ? [pair.home.id === chosen.plan.teamId ? 'away' : 'home']
          : []
    if (sides.length === 0) return none
    const justPlayed = new Set([last.match.homeTeamId, last.match.awayTeamId])
    const rows: TeamLineRow[] = teamLine(rotation)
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
  }, [mode, byHand, selected, last, pair.home.id, rotation, line, teams, outsideTeamId, session])

  const hint = useMemo<MatchUpHint>(() => {
    if (mode !== 'live' || !last) return undefined
    const outcome = outcomeOf(scoreOf(last.match, last.events))
    if (outcome === 'draw') return { kind: 'draw' }
    const winner = sideStart(last.match, last.events, outcome)
    const wins = winner ? streakOf(played, winner.id) : 0
    return winner && wins >= 2 ? { kind: 'streak', team: winner, wins } : undefined
  }, [mode, last, played])

  function adjust([home, away]: readonly TeamSheet[]): void {
    if (!home || !away) return
    setPlan({ ...plan, sides: { home, away, keepAsTeams: pair.keepAsTeams } })
  }

  /** A side spelled out by hand with someone in, and someone else out of both. */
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

  return {
    options,
    selected,
    choose(key: string) {
      const option = options.find((row) => row.key === key)
      const rule = option?.choice.kind === 'plan' ? ruleOf(option.choice.plan) : undefined
      if (rule) {
        setHandKey(undefined)
        setPlan({ ...without(plan, 'sides', 'rule', 'stays', 'entering'), ...rule })
      } else {
        setHandKey(key)
        setPlan(without(plan, 'sides', 'rule', 'stays'))
      }
    },
    teams: filledTeams,
    picks,
    pickTeams(next: { home?: TeamId; away?: TeamId }) {
      setPickedTeams(next)
      setPlan(without(plan, 'sides'))
    },
    pair,
    /** Change this one match's lineups. */
    adjust,
    /** Who sat out the last match and who played it, to show what changes. */
    last,
    /** Everyone of the day: who plays next and the people outside, in the order they come in. */
    line,
    entry,
    hint,
    /** Whether anything was said over the proposal. */
    touched:
      plan.sides !== undefined ||
      (plan.picks?.length ?? 0) > 0 ||
      (plan.out?.length ?? 0) > 0 ||
      (plan.entering?.length ?? 0) > 0,
    /** Name someone for a side, in place of someone else when given. */
    fill(side: Side, playerId: PlayerId, replacing?: PlayerId) {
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
          { teamId: pair[side].id, playerId },
        ],
        ...(out.length === 0 ? {} : { out }),
      })
    },
    /** Keep someone out of this match. */
    sitOut(playerId: PlayerId) {
      if (plan.sides) {
        byHandWith(undefined, [playerId])
        return
      }
      setPlan({
        ...plan,
        picks: (plan.picks ?? []).filter((pick) => pick.playerId !== playerId),
        out: [...(plan.out ?? []).filter((id) => id !== playerId), playerId],
      })
    },
    /** Take back what was said about someone: the proposal decides again. */
    release(playerId: PlayerId) {
      setPlan({
        ...plan,
        picks: (plan.picks ?? []).filter((pick) => pick.playerId !== playerId),
        out: (plan.out ?? []).filter((id) => id !== playerId),
      })
    },
    /** Who was named or kept out by hand. */
    named: new Set((plan.picks ?? []).map((pick) => pick.playerId)),
    resting: new Set(plan.out ?? []),
    /** The teams on the board: only one of them can keep a borrowed player. */
    boardTeamIds: new Set(teams.map((team) => team.id)),
    /** The team that comes in on a side. */
    enter(side: Side, teamId: TeamId) {
      const chosen = selected?.choice
      if (chosen?.kind !== 'plan') return
      if (chosen.plan.kind === 'bothOut') {
        const other = pair[side === 'home' ? 'away' : 'home'].id
        setPlan({ ...plan, entering: side === 'home' ? [teamId, other] : [other, teamId] })
      } else {
        setPlan({ ...plan, entering: [teamId] })
      }
    },
    /** Back to the proposal: nothing said about this match. */
    reset() {
      setHandKey(undefined)
      setPlan({})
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
        label: {
          id: 'change.team.move',
          values: { name: nameOf(squad, playerId), team: teamName(team) },
        },
      })
    },
  }
}

export type MatchUp = ReturnType<typeof useMatchUp>
