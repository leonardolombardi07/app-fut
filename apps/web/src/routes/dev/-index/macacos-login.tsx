import { displayName, fullName, GroupId, initials, shownPhoto } from '@repo/domain'
import { macacosIds } from '@repo/mocks'
import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { TextField } from '@/components/ui/field'
import { cn } from '@/lib/cn'
import { photoUrl, setActingPlayer, useMemberships, usePlayers, useViewer } from '@/lib/data'

const groupId = GroupId.parse(macacosIds.group)

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' })

/** Lower case without accents, so "joao" finds "João". */
function folded(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/**
 * Mock-phase login: become any person of the real group and open the app as
 * them. Reads the live data, so people added or renamed since the seed show.
 */
export function MacacosLogin() {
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
          {/* One column: the dev index is a narrow page at every width, and two cut names short. */}
          {shown.map(({ player, role, name, full }) => {
            const current = player.id === viewer.playerId
            const photo = shownPhoto(player)
            return (
              <li key={player.id}>
                <Link
                  to="/app"
                  onClick={() => {
                    setActingPlayer(player.id)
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
