import { displayName, type GroupStats, type Player, type PlayerId } from '@repo/domain'
import { ChevronsUpDown } from 'lucide-react'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { ComboboxMenu, type ComboboxOption } from '@/components/ui/combobox'
import { PlayerAvatar } from '../player-avatar'

/**
 * Whose numbers the Você tab shows: the viewer, else whoever is picked here
 * from the people with numbers in the period. A quiet control, the face and
 * the name, since the tab stays the viewer's; the list searches by name.
 */
export function YouPicker({
  stats,
  players,
  viewerId,
  value,
  onValueChange,
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
  viewerId: PlayerId
  /** The player shown. */
  value: PlayerId
  onValueChange: (playerId: PlayerId) => void
}) {
  const intl = useIntl()
  const label = intl.formatMessage({ id: 'stats.me.pick' })
  /* The viewer first, even without numbers here; then everyone with a row, by name. */
  const options = useMemo(() => {
    function optionOf(id: PlayerId): ComboboxOption<PlayerId>[] {
      const player = players.get(id)
      return player === undefined
        ? []
        : [
            {
              value: id,
              label: displayName(player),
              media: <PlayerAvatar player={player} size="sm" zoomable={false} />,
            },
          ]
    }
    const others = [...stats.players.keys()]
      .filter((id) => id !== viewerId)
      .flatMap(optionOf)
      .sort((a, b) => a.label.localeCompare(b.label, intl.locale))
    return [...optionOf(viewerId), ...others]
  }, [stats.players, players, viewerId, intl.locale])
  const shown = players.get(value)
  const shownName = shown === undefined ? '' : displayName(shown)

  return (
    <ComboboxMenu
      label={label}
      options={options}
      value={value}
      onValueChange={onValueChange}
      testId="you-picker"
      trigger={
        <button
          type="button"
          data-testid="you-picker"
          className="inline-flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-full border border-border bg-surface py-1 pr-3 pl-1 text-sm font-semibold text-text hover:bg-surface-muted data-popup-open:border-action md:min-h-9"
        >
          {/* Read whole, with the name the button shows in it. */}
          <span className="sr-only">
            {intl.formatMessage({ id: 'stats.me.pick.of' }, { name: shownName })}
          </span>
          {shown === undefined ? null : <PlayerAvatar player={shown} size="sm" zoomable={false} />}
          <span aria-hidden="true" className="min-w-0 truncate">
            {shownName}
          </span>
          <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
        </button>
      }
    />
  )
}

/** The player a Você tab shows: the one asked for, when they have numbers here; else the viewer. */
export function youSubject(
  stats: GroupStats,
  viewerId: PlayerId,
  asked: PlayerId | undefined,
): PlayerId {
  return asked !== undefined && stats.players.has(asked) ? asked : viewerId
}

/** The address keeps the viewer out: their own numbers are the tab's default. */
export function youSubjectParam(playerId: PlayerId, viewerId: PlayerId): PlayerId | undefined {
  return playerId === viewerId ? undefined : playerId
}
