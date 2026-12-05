import {
  emptyLineup,
  paletteColours,
  teamPalette,
  proposeNextMatches,
  reinforcementsOf,
  repeatMatch,
  sharedPlayers,
  sideStart,
  squadOf,
  withoutPlayers,
  wornAgainst,
  type Bonds,
  type NextMatch,
  type NextPlan,
  type Session,
  type TeamId,
  type TeamSheet,
} from '@repo/domain'
import { useMemo, useState } from 'react'
import { useIntl } from 'react-intl'
import { newTeamId } from '@/lib/data'
import { balanceRules } from '../../../../-shared/team-editor/suggest-teams'
import { type SessionPlay } from '../use-session-play'
import { type Squad } from '../../../../-shared/use-squad'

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
 */

export type Choice =
  | { kind: 'plan'; plan: NextPlan }
  /** Two of the session's teams, picked by hand. */
  | { kind: 'teams' }
  /** Colours only: just the score. */
  | { kind: 'bare' }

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
  const { teams, matches, eventsByMatch } = play
  const [bareIds] = useState(() => [newTeamId(), newTeamId()] as const)
  const [chosenKey, setChosenKey] = useState<string>()
  const [pickedTeams, setPickedTeams] = useState<{ home?: TeamId; away?: TeamId }>({})
  const [edited, setEdited] = useState<MatchUpPair>()

  const played = useMemo(
    () =>
      matches
        .filter((match) => match.status === 'finished')
        .map((match) => ({ match, events: eventsByMatch.get(match.id) ?? [] })),
    [matches, eventsByMatch],
  )
  const last = played.at(-1)

  const proposals = useMemo<NextMatch[]>(
    () =>
      proposeNextMatches({
        players: squad.pool,
        teams,
        played,
        playersPerTeam: session.playersPerTeam,
        balance: balanceRules(bonds, squad.poolIds, 'mixed'),
      }),
    [squad, teams, played, session.playersPerTeam, bonds],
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
    return list
  }, [proposals, repeats, filledTeams.length])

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

  const selected =
    options.find((option) => option.key === chosenKey) ??
    options.find((option) => option.key === defaultKey) ??
    options.at(-1)

  const picks = useMemo(() => {
    const home = filledTeams.find((team) => team.id === pickedTeams.home) ?? filledTeams[0]
    const away =
      filledTeams.find((team) => team.id === pickedTeams.away && team.id !== home?.id) ??
      filledTeams.find((team) => team.id !== home?.id)
    return { home, away }
  }, [filledTeams, pickedTeams])

  const proposed = useMemo(() => {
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

  const pair: MatchUpPair = edited ?? {
    home: proposed.home,
    away: proposed.away,
    keepAsTeams: proposed.keepAsTeams,
  }

  function adjust([home, away]: readonly TeamSheet[]): void {
    if (!home || !away) return
    setEdited({ home, away, keepAsTeams: proposed.keepAsTeams })
  }

  return {
    options,
    selected,
    choose(key: string) {
      setChosenKey(key)
      setEdited(undefined)
    },
    teams: filledTeams,
    picks,
    pickTeams(next: { home?: TeamId; away?: TeamId }) {
      setPickedTeams(next)
      setEdited(undefined)
    },
    pair,
    /** Change this one match's lineups. */
    adjust,
    /** Who sat out the last match and who played it, to show what changes. */
    last,
  }
}

export type MatchUp = ReturnType<typeof useMatchUp>
