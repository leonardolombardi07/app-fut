import {
  attributesIn,
  detailValue,
  groupValue,
  type AttributeGroup,
  type SkillScore,
} from '@repo/domain'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { Segmented } from '@/components/ui/segmented'
import { cn } from '@/lib/cn'
import { SkillsTable, type Contender } from './comparison'
import { Radar } from './radar'

/** What the radar plots: one axis per group, or every attribute there is. */
type RadarView = 'groups' | 'detailed'

const views: readonly RadarView[] = ['groups', 'detailed']

type Axis = {
  id: string
  short: string
  title: string
  /** The group a detail belongs to; none for a group's own axis. */
  kicker: string | undefined
  /** The group's place, so its details are shaded together. */
  band: number
  values: readonly [SkillScore | null, SkillScore | null]
}

/**
 * Every attribute that exists for the two. A group either of them rated in
 * detail opens into its details (a plain number reads as each of them, as in
 * the table). A group both rated with one plain number stays one axis: its
 * details would be invented precision. A group nobody rated is left out.
 */
function useDetailedAxes(
  pair: readonly [Contender, Contender],
  groups: readonly AttributeGroup[],
): readonly Axis[] {
  const intl = useIntl()
  return groups.flatMap((group, band): Axis[] => {
    const scores = pair.map((person) => person.attributes[group])
    const title = intl.formatMessage({ id: `attribute.group.${group}` })
    if (scores.some((score) => score?.kind === 'detailed')) {
      return attributesIn(group).map(({ name }) => ({
        id: name,
        short: intl.formatMessage({ id: `attribute.short.${name}` }),
        title: intl.formatMessage({ id: `attribute.${name}` }),
        kicker: title,
        band,
        values: [
          detailValue(pair[0].attributes, group, name),
          detailValue(pair[1].attributes, group, name),
        ] as const,
      }))
    }
    if (scores.every((score) => score === undefined)) return []
    return [
      {
        id: group,
        short: intl.formatMessage({ id: `attribute.short.${group}` }),
        title,
        kicker: undefined,
        band,
        values: [
          groupValue(pair[0].attributes, group),
          groupValue(pair[1].attributes, group),
        ] as const,
      },
    ]
  })
}

function useGroupAxes(
  pair: readonly [Contender, Contender],
  groups: readonly AttributeGroup[],
): readonly Axis[] {
  const intl = useIntl()
  return groups.map((group, band) => ({
    id: group,
    short: intl.formatMessage({ id: `attribute.short.${group}` }),
    title: intl.formatMessage({ id: `attribute.group.${group}` }),
    kicker: undefined,
    band,
    values: [groupValue(pair[0].attributes, group), groupValue(pair[1].attributes, group)] as const,
  }))
}

/**
 * The two's attributes as a radar beside the table that says the same. The
 * radar shows the groups, or every attribute ("Detalhado"); the table then
 * starts with every group open, so it still holds every number the picture
 * draws. The choice lasts while the card is shown, like the table's open rows.
 */
export function SkillsView({
  pair,
  groups,
}: {
  pair: readonly [Contender, Contender]
  groups: readonly AttributeGroup[]
}) {
  const intl = useIntl()
  const [view, setView] = useState<RadarView>('groups')
  const groupAxes = useGroupAxes(pair, groups)
  const detailedAxes = useDetailedAxes(pair, groups)
  /* Where nobody rated a group in detail, the detailed web is the groups' one: no choice to offer. */
  const hasDetails = detailedAxes.some((axis) => axis.kicker !== undefined)
  const detailed = hasDetails && view === 'detailed'
  const axes = detailed ? detailedAxes : groupAxes
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {hasDetails ? (
        <div className="w-full @md:w-64 @md:self-end" data-testid="compare-radar-view">
          <Segmented
            label={intl.formatMessage({ id: 'compare.radarView' })}
            value={view}
            onValueChange={setView}
            options={views.map((each) => ({
              value: each,
              label: intl.formatMessage({ id: `compare.radarView.${each}` }),
            }))}
          />
        </div>
      ) : null}
      {/*
       * Side by side where the card is wide; every attribute needs a bigger
       * web, so it pairs with the table only on a wide screen.
       */}
      <div
        className={cn(
          'grid grid-cols-1 items-start gap-4',
          detailed ? '@5xl:grid-cols-2' : '@2xl:grid-cols-2',
        )}
      >
        {/* Beside the long table of every attribute, it stays in sight as the rows scroll by. */}
        <div
          className={cn(
            'mx-auto w-full',
            detailed ? 'max-w-lg @5xl:sticky @5xl:top-4' : 'max-w-sm',
          )}
        >
          <Radar
            axes={axes.map((axis) => axis.short)}
            titles={axes.map((axis) => axis.title)}
            kickers={axes.map((axis) => axis.kicker)}
            {...(detailed ? { bands: axes.map((axis) => axis.band) } : {})}
            names={pair.map((person) => person.name)}
            series={[0, 1].map((side) => axes.map((axis) => axis.values[side] ?? null))}
            label={intl.formatMessage({
              id: detailed ? 'compare.radar.detailed' : 'compare.radar',
            })}
          />
        </div>
        <SkillsTable
          /* Opened afresh with the view, so the rows match the picture. */
          key={String(detailed)}
          pair={pair}
          groups={groups}
          captionHidden
          open={detailed}
        />
      </div>
    </div>
  )
}
