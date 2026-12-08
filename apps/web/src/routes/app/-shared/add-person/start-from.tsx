import { displayName, overallOf, type Membership, type Player, type Position } from '@repo/domain'
import { Copy } from 'lucide-react'
import { Suspense, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { FieldHelp } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { useFormat } from '@/lib/format'
import { onDemand } from '@/lib/on-demand'
import { dot } from '@/lib/punctuation'
import { PlayerAvatar } from '../player-avatar'
import { type Professional } from './professionals/pro-picker'

export type Source = { membership: Membership; player: Player }

/* The sample and its list load only when someone opens "um profissional". */
const proPicker = onDemand(() =>
  import('./professionals/pro-picker').then((module) => module.ProPicker),
)

type From = 'group' | 'pro'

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
 * From someone in the group, or (for whoever rates players) from a
 * professional, for the shape of the player and never the level: the group's
 * scale is its own (architecture.md, "Skill and friendship"). Whoever rates sees each group player's
 * overall at the position being added, best first; anyone else sees names and
 * positions only.
 */
export function StartFrom({
  members,
  position,
  rates,
  sourceId,
  onSourceChange,
  onCopyAll,
  onPickPro,
}: {
  members: readonly Source[]
  /** For the overall each is shown with. */
  position: Position | undefined
  rates: boolean
  sourceId: Membership['id'] | undefined
  onSourceChange: (id: Membership['id']) => void
  onCopyAll: (source: Source) => void
  onPickPro: (pro: Professional) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  /* Nobody in the group yet: a professional is the only place to start from. */
  const [chosen, setFrom] = useState<From>(members.length === 0 ? 'pro' : 'group')
  const from: From = rates ? chosen : 'group'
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
  const proLabel = intl.formatMessage({ id: 'create.player.from.pro' })
  return (
    <section className="flex flex-col gap-2" data-testid="person-start-from">
      {rates ? (
        <div data-testid="person-start-from-source">
          <Segmented<From>
            label={intl.formatMessage({ id: 'create.player.from' })}
            showLabel
            value={from}
            onValueChange={setFrom}
            options={[
              { value: 'group', label: intl.formatMessage({ id: 'create.player.from.group' }) },
              { value: 'pro', label: intl.formatMessage({ id: 'create.player.from.pro.option' }) },
            ]}
          />
        </div>
      ) : null}
      {from === 'pro' ? (
        <div className="flex flex-col gap-2">
          <span className="flex items-center gap-1 text-sm font-semibold">
            {proLabel}
            <FieldHelp
              label={proLabel}
              help={intl.formatMessage({ id: 'create.player.from.pro.help' })}
            />
          </span>
          <Suspense fallback={<div className="min-h-48" aria-hidden="true" />}>
            <proPicker.Component onPick={onPickPro} />
          </Suspense>
        </div>
      ) : members.length === 0 ? null : (
        <>
          <Combobox
            label={intl.formatMessage({
              id: rates ? 'create.player.from.member' : 'create.player.from',
            })}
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
        </>
      )}
    </section>
  )
}
