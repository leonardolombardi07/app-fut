import { displayName, fullName, GroupId, initials, shownPhoto } from '@repo/domain'
import { macacosIds, type Persona } from '@repo/mocks/ids'
import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { cn } from '@/lib/cn'
import {
  photoUrl,
  setActingPlayer,
  setPersona,
  useMemberships,
  usePlayers,
  useViewer,
} from '@/lib/data'

/*
 * Mock-phase login, until real authentication exists: who the app acts as.
 * Used by the `/dev` index and by the app's own switch of user.
 */

const personaOrder: readonly Persona[] = [
  'organizer',
  'player',
  'guest',
  'goalkeeper',
  'newcomer',
  'macacos',
]

/**
 * How a pick takes effect. By default at once, where nothing on screen
 * depends on who is looking (the `/dev` index). Inside the app the caller
 * leaves the current screen first: a group's page would react to the new
 * person (send an outsider to the group's public page) before the trip home.
 */
export type Switch = (apply: () => void) => void

function now(apply: () => void) {
  apply()
}

/**
 * The seed's named personas as toggles in two columns, not a segmented
 * control: six do not fit one line at 360, and every place this shows is narrow.
 */
export function PersonaPicker({
  labelledBy,
  switching = now,
}: {
  /** The id of the heading that names the choice. */
  labelledBy: string
  switching?: Switch
}) {
  const viewer = useViewer()
  return (
    <div role="group" aria-labelledby={labelledBy} className="grid grid-cols-2 gap-2">
      {personaOrder.map((persona) => (
        <Button
          key={persona}
          variant={viewer.persona === persona ? 'primary' : 'secondary'}
          aria-pressed={viewer.persona === persona}
          onClick={() => {
            switching(() => {
              setPersona(persona)
            })
          }}
          data-testid="dev-persona"
        >
          <FormattedMessage id={`dev.persona.${persona}`} />
        </Button>
      ))}
    </div>
  )
}

const groupId = GroupId.parse(macacosIds.group)

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' })

/** Lower case without accents, so "joao" finds a name typed with them. */
function folded(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/**
 * Become any person of the real group and open the app as them. Reads the
 * live data, so people added or renamed since the seed show.
 */
export function MacacosLogin({ switching }: { switching?: Switch }) {
  const intl = useIntl()
  const viewer = useViewer()
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  const [query, setQuery] = useState('')

  const people = useMemo(
    () =>
      memberships
        .flatMap((membership) => {
          const player = players.get(membership.playerId)
          return player === undefined
            ? []
            : [{ player, role: membership.role, name: displayName(player), full: fullName(player) }]
        })
        .sort((a, b) => collator.compare(a.name, b.name)),
    [memberships, players],
  )

  const shown = useMemo(() => {
    const needle = folded(query.trim())
    if (needle === '') return people
    return people.filter(
      (person) => folded(person.name).includes(needle) || folded(person.full).includes(needle),
    )
  }, [people, query])

  return (
    <div className="flex flex-col gap-3">
      <TextField
        type="search"
        label={intl.formatMessage({ id: 'dev.macacos.search' })}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
        }}
        data-testid="dev-macacos-search"
      />
      {shown.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="dev.macacos.empty" />
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-1">
          {/* One column: every place this shows is narrow, and two cut names short. */}
          {shown.map(({ player, role, name, full }) => {
            const current = player.id === viewer.playerId
            const photo = shownPhoto(player)
            return (
              <li key={player.id}>
                <Link
                  to="/app"
                  onClick={(event) => {
                    function apply() {
                      setActingPlayer(player.id)
                    }
                    /* Without a `switching`, the link itself is the trip home. */
                    if (switching === undefined) {
                      apply()
                      return
                    }
                    event.preventDefault()
                    switching(apply)
                  }}
                  aria-current={current ? 'true' : undefined}
                  data-testid="dev-macacos-player"
                  className={cn(
                    'flex min-h-12 items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-surface-muted',
                    current && 'bg-surface-muted',
                  )}
                >
                  <Avatar
                    initials={initials(full)}
                    src={photo === undefined ? undefined : photoUrl(photo)}
                    size="sm"
                  />
                  <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                  <span className="shrink-0 text-xs text-text-muted">
                    <FormattedMessage id={`dev.macacos.role.${role}`} />
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
