import { displayName, type Player } from '@repo/domain'
import { CircleHelp } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Tooltip } from '@/components/ui/tooltip'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { PlayerLink } from '../../../../-shared/player-peek'
import { abilityIcon, abilityText } from '../../-shared/abilities/ability-card'
import { type AbilityCard } from '../../-shared/abilities/deck'

/**
 * Every player with an ability and what they have, the ones not discovered
 * yet as a "?": the deck seen from the players' side, without spoiling it.
 */
export function WhoHas({
  byPlayer,
  discovered,
}: {
  byPlayer: readonly { player: Player; cards: readonly AbilityCard[] }[]
  discovered: ReadonlySet<string>
}) {
  const intl = useIntl()
  return (
    <Card className="flex flex-col gap-3 p-0" data-testid="abilities-by-player">
      <p className="px-4 pt-4 text-sm text-text-muted">
        <FormattedMessage id="abilities.byPlayer.hint" />
      </p>
      <ul className="flex max-h-120 flex-col overflow-y-auto pb-2 scroll-thin">
        {byPlayer.map(({ player, cards }) => (
          <li
            key={player.id}
            className="flex min-h-12 items-center gap-3 border-t border-border px-4 py-1.5"
          >
            <PlayerLink playerId={player.id} redundant className="shrink-0 rounded-full">
              <PlayerAvatar player={player} size="sm" zoomable={false} />
            </PlayerLink>
            <PlayerLink
              playerId={player.id}
              className="min-w-0 flex-1 truncate font-semibold underline-offset-4 hover:underline"
            >
              {displayName(player)}
            </PlayerLink>
            <ul className="flex shrink-0 gap-1">
              {cards.map((card) => {
                const known = discovered.has(card.key)
                const label = known
                  ? abilityText(intl, card.ability).name
                  : intl.formatMessage({ id: 'abilities.byPlayer.hidden' })
                const Icon = known ? abilityIcon(card.ability) : CircleHelp
                return (
                  <li key={card.key}>
                    <Tooltip label={label}>
                      <span
                        role="img"
                        aria-label={label}
                        tabIndex={0}
                        className={
                          known
                            ? 'inline-flex size-8 items-center justify-center rounded-md bg-action text-on-action'
                            : 'inline-flex size-8 items-center justify-center rounded-md border border-dashed border-border text-text-muted'
                        }
                      >
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                    </Tooltip>
                  </li>
                )
              })}
            </ul>
          </li>
        ))}
      </ul>
    </Card>
  )
}
