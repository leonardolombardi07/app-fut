import { displayName, overallOf, type Membership, type Player, type Position } from '@repo/domain'
import { Copy } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { PlayerAvatar } from '../player-avatar'

/** Someone in the group a new player can start from. */
export type Source = { membership: Membership; player: Player }

type Ranked = { source: Source; overall: ReturnType<typeof overallOf> }

/**
 * Best first, unrated last, then by name. At module scope because React
 * Compiler cannot yet lower `??` inside `||` in a component.
 */
function byRating(a: Ranked, b: Ranked): number {
  const ratingOrder = (b.overall ?? -1) - (a.overall ?? -1)
  return (
    ratingOrder || displayName(a.source.player).localeCompare(displayName(b.source.player), 'pt-BR')
  )
}

/**
 * Pick someone in the group who plays like the new player, then copy all of
 * how they play at once; each section below can also copy its own part.
 * Whoever rates players sees each one's overall at the position being added,
 * best first; anyone else sees names and positions only.
 */
export function StartFrom({
  members,
  position,
  rates,
  sourceId,
  onSourceChange,
  onCopyAll,
}: {
  members: readonly Source[]
  /** The new player's position so far, for the overall each is shown with. */
  position: Position | undefined
  rates: boolean
  sourceId: Membership['id'] | undefined
  onSourceChange: (id: Membership['id']) => void
  onCopyAll: (source: Source) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const ranked = useMemo(
    () =>
      members
        .map((source) => ({
          source,
          overall: rates ? overallOf(source.membership.attributes, position) : null,
        }))
        .sort(byRating),
    [members, position, rates],
  )
  const source = members.find((each) => each.membership.id === sourceId)
  return (
    <section className="flex flex-col gap-2" data-testid="person-start-from">
      <Combobox
        label={intl.formatMessage({ id: 'create.player.from' })}
        help={intl.formatMessage({ id: 'create.player.from.help' })}
        placeholder={intl.formatMessage({ id: 'create.player.from.placeholder' })}
        value={sourceId}
        data-testid="person-copy"
        options={ranked.map(({ source: row, overall }) => ({
          value: row.membership.id,
          label: displayName(row.player),
          media: <PlayerAvatar player={row.player} size="sm" zoomable={false} />,
          detail: [
            intl.formatMessage({ id: `position.short.${row.player.position ?? 'none'}` }),
            ...(rates ? [format.score(overall)] : []),
          ].join(dot),
        }))}
        onValueChange={onSourceChange}
      />
      {source === undefined ? null : (
        <Button
          variant="secondary"
          className="self-start"
          data-testid="person-copy-all"
          onClick={() => {
            onCopyAll(source)
          }}
        >
          <Copy aria-hidden="true" className="size-4" />
          <FormattedMessage
            id="create.player.from.all"
            values={{ name: displayName(source.player) }}
          />
        </Button>
      )}
    </section>
  )
}
