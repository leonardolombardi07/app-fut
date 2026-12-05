import {
  competitionTeamLabel,
  sessionTeamLabel,
  sideLabel,
  type TeamId,
  type TeamLabel,
} from '@repo/domain'
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { useIntl, type IntlShape } from 'react-intl'

/*
 * The edge where a team's label becomes words (architecture.md section 18,
 * "Team names"): a team with no name reads "Time 2" here and nowhere is it
 * stored so. Sort and search by these words, never by `team.name`.
 */

/** A team, or a match's side with its team's id: a side may carry the place it had. */
type Named = { id: TeamId; name?: string | undefined; ordinal?: number | undefined }

/**
 * Words for a team of the place in sight: `useTeamName()`, passed to what
 * builds a label. Empty for no team (one not found, or not known yet).
 */
export type TeamNamer = (team: Named | undefined) => string

/** A team's label in words. */
export function labelText(intl: IntlShape, label: TeamLabel): string {
  switch (label.kind) {
    case 'name':
      return label.name
    case 'ordinal':
      return intl.formatMessage({ id: 'teamLabel.ordinal' }, { number: label.ordinal })
    case 'none':
      return intl.formatMessage({ id: 'teamLabel.none' })
  }
}

/**
 * A championship team's name by id, in words; empty for an id the
 * championship does not have (a team since removed).
 */
export function competitionTeamNameById(
  intl: IntlShape,
  competition: { teams: readonly Named[] },
  teamId: TeamId,
): string {
  const team = competition.teams.find((row) => row.id === teamId)
  return team === undefined ? '' : competitionTeamName(intl, competition, team)
}

/** What a championship team is called now, in words. */
export function competitionTeamName(
  intl: IntlShape,
  competition: { teams: readonly { id: TeamId }[] },
  team: Named,
): string {
  return labelText(intl, competitionTeamLabel(competition, team))
}

/** What a session team is called now, in words. */
export function sessionTeamName(
  intl: IntlShape,
  teams: readonly { id: TeamId; order: number }[],
  team: Named,
): string {
  return labelText(intl, sessionTeamLabel(teams, team))
}

/** What a match side was called when it played, in words; empty for no side. */
export function sideName(
  intl: IntlShape,
  side: { name?: string | undefined; ordinal?: number | undefined } | undefined,
): string {
  return side === undefined ? '' : labelText(intl, sideLabel(side))
}

/** A team's words by id; empty for an id not among `teams` (a team since removed). */
export function teamNameById(
  name: TeamNamer,
  teams: ReadonlyMap<TeamId, Omit<Named, 'id'>>,
  teamId: TeamId,
): string {
  const team = teams.get(teamId)
  return team === undefined ? '' : name({ ...team, id: teamId })
}

/** Orders team names as people read them: "Time 9" before "Time 10". */
export const byTeamName = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

type Resolve = (team: Named) => TeamLabel

/* Outside a provider only a name is known: a nameless team reads a plain "Time". */
function nameOnly(team: Named): TeamLabel {
  return team.name === undefined ? { kind: 'none' } : { kind: 'name', name: team.name }
}

const TeamLabels = createContext<Resolve>(nameOnly)

/**
 * The numbering of a provider, kept current, for what it opens elsewhere in
 * the tree (the side panel sits above every screen): see `TeamNamesFrom`.
 */
export type TeamNamesSource = {
  get: () => Resolve
  subscribe: (listener: () => void) => () => void
}

function namesStore(): TeamNamesSource & { set: (resolve: Resolve) => void } {
  let current: Resolve = nameOnly
  const listeners = new Set<() => void>()
  return {
    get() {
      return current
    },
    set(resolve) {
      current = resolve
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return function unsubscribe() {
        listeners.delete(listener)
      }
    },
  }
}

const TeamNamesSources = createContext<TeamNamesSource | undefined>(undefined)

/** The numbering of the nearest `TeamNamesProvider`, to carry it out of the tree. */
export function useTeamNamesSource(): TeamNamesSource | undefined {
  return useContext(TeamNamesSources)
}

/** Numbers the teams below as `source` does now, and follows its changes. */
export function TeamNamesFrom({
  source,
  children,
}: {
  source: TeamNamesSource
  children: ReactNode
}) {
  const resolve = useSyncExternalStore(source.subscribe, source.get, source.get)
  return <TeamLabels.Provider value={resolve}>{children}</TeamLabels.Provider>
}

/**
 * Says how the teams below are numbered, for components shared by a session
 * and a championship (the board, a team's page), which cannot tell which
 * they are in. Wrap them where the place is known.
 */
export function TeamNamesProvider({
  place,
  children,
}: {
  place:
    | {
        kind: 'competition'
        competition: { teams: readonly { id: TeamId }[] }
        /** The board's teams, some maybe not saved yet: those come after the saved ones. */
        board?: readonly { id: TeamId; order: number }[]
      }
    | { kind: 'session'; teams: readonly { id: TeamId; order: number }[] }
  children: ReactNode
}) {
  const numbered =
    place.kind === 'competition'
      ? {
          teams: [
            ...place.competition.teams,
            ...(place.board ?? [])
              .filter((team) => !place.competition.teams.some((saved) => saved.id === team.id))
              .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)),
          ],
        }
      : undefined
  function resolve(team: Named): TeamLabel {
    if (place.kind === 'session') return sessionTeamLabel(place.teams, team)
    return competitionTeamLabel(numbered ?? place.competition, team)
  }
  const [store] = useState(namesStore)
  useEffect(
    function share() {
      store.set(resolve)
    },
    [store, resolve],
  )
  return (
    <TeamNamesSources value={store}>
      <TeamLabels.Provider value={resolve}>{children}</TeamLabels.Provider>
    </TeamNamesSources>
  )
}

/** What a team of the place around is called now, in words (see `TeamNamesProvider`). */
export function useTeamName(): TeamNamer {
  const intl = useIntl()
  const resolve = useContext(TeamLabels)
  return function teamName(team: Named | undefined): string {
    if (team === undefined) return ''
    /* A side remembers its label from when it played: the past is not renumbered. */
    const remembered = team.name !== undefined || team.ordinal !== undefined
    return labelText(intl, remembered ? sideLabel(team) : resolve(team))
  }
}
