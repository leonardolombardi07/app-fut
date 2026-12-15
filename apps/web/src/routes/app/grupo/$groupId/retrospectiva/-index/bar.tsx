import { displayName, type GroupId, type Player, type PlayerId } from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { ComboboxMenu, type ComboboxOption } from '@/components/ui/combobox'
import { Menu, MenuRadioGroup, MenuRadioItem } from '@/components/ui/menu'
import { cn } from '@/lib/cn'
import { BackLink } from '../../../../-shared/back-link'
import { PlayerAvatar } from '../../../../-shared/player-avatar'

const pillClass =
  'inline-flex min-h-11 min-w-0 items-center gap-2 rounded-full border border-stage-line bg-stage-raised text-sm font-semibold text-on-stage hover:border-on-stage-muted focus-visible:outline-2 focus-visible:outline-volt data-popup-open:border-volt'

/** Whose year and which year, always in reach: the story under it changes with them. */
export function Bar({
  groupId,
  players,
  withNumbers,
  viewerId,
  playerId,
  onPlayerChange,
  years,
  year,
  onYearChange,
  children,
}: {
  groupId: GroupId
  players: ReadonlyMap<PlayerId, Player>
  /** Who has a story to tell in the year. */
  withNumbers: ReadonlySet<PlayerId>
  viewerId: PlayerId
  playerId: PlayerId
  onPlayerChange: (playerId: PlayerId) => void
  /** Newest first. */
  years: readonly number[]
  year: number
  onYearChange: (year: number) => void
  /** The place in the story, once there is one. */
  children?: ReactNode
}) {
  const intl = useIntl()
  const shown = players.get(playerId)
  const choose = intl.formatMessage({ id: 'retrospective.pick.player' })
  /* The viewer first, even with nothing in the year; then everyone with numbers, by name. */
  const options = useMemo(() => {
    function optionOf(id: PlayerId): ComboboxOption<PlayerId>[] {
      const player = players.get(id)
      if (player === undefined) return []
      return [
        {
          value: id,
          label: displayName(player),
          media: <PlayerAvatar player={player} size="sm" zoomable={false} />,
        },
      ]
    }
    const others = [...withNumbers]
      .filter((id) => id !== viewerId)
      .flatMap(optionOf)
      .sort((a, b) => a.label.localeCompare(b.label, intl.locale))
    return [...optionOf(viewerId), ...others]
  }, [players, withNumbers, viewerId, intl.locale])

  return (
    <header className="flex min-w-0 shrink-0 items-center gap-2 bg-stage px-3 py-2 text-on-stage">
      <BackLink
        to="/app/grupo/$groupId/jogadores"
        params={{ groupId }}
        className="ml-0 text-on-stage hover:bg-stage-raised"
      />
      <ComboboxMenu
        label={choose}
        options={options}
        value={playerId}
        onValueChange={onPlayerChange}
        testId="retro-player"
        trigger={
          <button
            type="button"
            data-testid="retro-player"
            className={cn(pillClass, 'py-1 pr-3 pl-1')}
          >
            {shown === undefined ? (
              <span className="pl-2">{choose}</span>
            ) : (
              <>
                <span className="sr-only">
                  {intl.formatMessage(
                    { id: 'retrospective.pick.player.of' },
                    { name: displayName(shown) },
                  )}
                </span>
                <PlayerAvatar player={shown} size="sm" zoomable={false} />
                <span aria-hidden="true" className="min-w-0 truncate">
                  {displayName(shown)}
                </span>
              </>
            )}
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-on-stage-muted" />
          </button>
        }
      />
      <Menu
        align="start"
        trigger={
          <button
            type="button"
            data-testid="retro-year"
            className={cn(pillClass, 'shrink-0 px-3 tabular-nums')}
          >
            <span className="sr-only">
              {intl.formatMessage({ id: 'retrospective.pick.year.of' }, { year: String(year) })}
            </span>
            <span aria-hidden="true">{year}</span>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-on-stage-muted" />
          </button>
        }
      >
        <MenuRadioGroup
          heading={intl.formatMessage({ id: 'retrospective.pick.year' })}
          value={String(year)}
          onValueChange={(next) => {
            onYearChange(Number(next))
          }}
        >
          {years.map((each) => (
            <MenuRadioItem key={each} value={String(each)} testId={`retro-year-${String(each)}`}>
              {each}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </Menu>
      <div className="ml-auto flex shrink-0 items-center">{children}</div>
    </header>
  )
}
