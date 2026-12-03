import {
  fieldGroups,
  groupValue,
  initials,
  type AttributeGroup,
  type Bonds,
  type PlayerId,
} from '@repo/domain'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Combobox } from '@/components/ui/combobox'
import { EmptyState } from '@/components/ui/empty-state'
import { cn } from '@/lib/cn'
import { PlayerAvatar } from '../player-avatar'
import { ScoreChip } from '../skill/score-chip'
import { BetweenThem } from './between-them'
import { Comparison, type Contender } from './comparison'
import { Radar, seriesStyle } from './radar'
import { type Candidate } from './use-contenders'

/**
 * Where the comparison scrolls, which decides what its sticky parts stick
 * under: a page has the app's header above it, a panel only its own top.
 */
const placement = {
  page: { names: 'top-16 -mx-4 px-4 md:mx-0 md:px-0', radar: '@3xl:top-36' },
  /* A panel scrolls inside 1rem of padding: the names cover it rather than leave a gap. */
  panel: { names: '-top-4', radar: '@3xl:top-12' },
} as const

/** Chooses one side of the comparison. Choosing nobody clears it. */
export function ContenderPicker({
  side,
  value,
  other,
  contenders,
  onChange,
}: {
  side: 'a' | 'b'
  value: PlayerId | undefined
  /** Who is on the other side, so nobody is compared with themselves. */
  other: PlayerId | undefined
  contenders: ReadonlyMap<PlayerId, Candidate>
  onChange: (playerId: PlayerId | undefined) => void
}) {
  const intl = useIntl()
  const options = [...contenders].filter(([id]) => id !== other)
  const here = options.filter(([, person]) => person.here)
  const rest = options.filter(([, person]) => !person.here)
  return (
    <Combobox
      label={intl.formatMessage({ id: side === 'a' ? 'compare.first' : 'compare.second' })}
      value={value ?? ''}
      data-testid={`compare-${side}`}
      options={[
        { value: '', label: intl.formatMessage({ id: 'compare.choose' }) },
        ...[...here, ...rest].map(([id, person]) => ({
          value: id,
          label: person.name,
          media: <PlayerAvatar player={person.player} size="sm" zoomable={false} />,
          ...(here.length > 0 && rest.length > 0
            ? {
                group: intl.formatMessage({
                  id: person.here ? 'compare.playing' : 'compare.others',
                }),
              }
            : {}),
        })),
      ]}
      onValueChange={(chosen) => {
        onChange([...contenders.keys()].find((key) => key === chosen))
      }}
    />
  )
}

/**
 * Two players side by side: who they are, the web of their groups, what they
 * have between them and the table. Laid out by its own width, so it reads the
 * same on a page and in the narrow panel beside the roster.
 */
export function CompareBody({
  pickers,
  a,
  b,
  bonds,
  extra,
  place,
  onOpen,
}: {
  /** Above everything: how the two are chosen. */
  pickers: ReactNode
  a: Contender | undefined
  b: Contender | undefined
  bonds: Bonds
  /** Under what they have between them, once both are chosen, e.g. trading teams. */
  extra?: ReactNode
  place: keyof typeof placement
  /** Show one of the two on their own: their names become the way there. */
  onOpen?: ((playerId: PlayerId) => void) | undefined
}) {
  const intl = useIntl()
  const keepers =
    a?.player.position === 'goalkeeper' || b?.player.position === 'goalkeeper'
      ? (['goalkeeping'] as const)
      : []
  const groups: AttributeGroup[] = [...fieldGroups, ...keepers]

  return (
    <div className="@container flex flex-col gap-4 md:gap-6">
      {pickers}

      {a || b ? (
        /* Stays in sight while the numbers scroll. */
        <div
          className={cn(
            'sticky z-10 grid grid-cols-2 gap-3 border-b border-border bg-surface py-2 @3xl:gap-8',
            placement[place].names,
          )}
        >
          {[a, b].map((person, index) => (
            <div key={index} className="flex min-w-0 items-center gap-2">
              {person ? (
                <>
                  <Avatar initials={initials(person.name)} size="sm" shape="square" />
                  <p className="min-w-0 flex-1">
                    {onOpen ? (
                      <button
                        type="button"
                        className="block max-w-full truncate text-left font-semibold underline decoration-border underline-offset-4 hover:decoration-text"
                        data-testid={`compare-open-${index === 0 ? 'a' : 'b'}`}
                        onClick={() => {
                          onOpen(person.player.id)
                        }}
                      >
                        {person.name}
                      </button>
                    ) : (
                      <span className="block truncate font-semibold">{person.name}</span>
                    )}
                    <span
                      aria-hidden="true"
                      className={cn('block w-8 border-t-4', seriesStyle[index]?.swatch)}
                    />
                  </p>
                  <ScoreChip value={person.score} />
                </>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title={intl.formatMessage({ id: 'compare.empty' })} />
      )}

      {a || b ? (
        <div className="grid grid-cols-1 items-start gap-6 @3xl:grid-cols-5 @3xl:gap-10">
          <div
            className={cn(
              'flex min-w-0 flex-col gap-3 @3xl:sticky @3xl:col-span-2',
              placement[place].radar,
            )}
          >
            <Radar
              axes={groups.map((id) => intl.formatMessage({ id: `attribute.short.${id}` }))}
              series={[a, b].map((person) =>
                person ? groups.map((id) => groupValue(person.attributes, id)) : undefined,
              )}
            />
            {a && b ? (
              <>
                <BetweenThem bonds={bonds} a={a.player.id} b={b.player.id} />
                {extra}
              </>
            ) : null}
          </div>
          <div className="min-w-0 @3xl:col-span-3">
            {a && b ? (
              <Comparison pair={[a, b]} groups={groups} />
            ) : (
              <p className="text-text-muted">
                <FormattedMessage id="compare.pickSecond" />
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
