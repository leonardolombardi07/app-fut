import { Attributes, Position, initials, overallOf } from '@repo/domain'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { z } from 'zod'
import { Avatar } from '@/components/ui/avatar'
import { Chip } from '@/components/ui/chip'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { needlesOf, normalize } from '@/lib/search'
/* Written by `apps/web/scripts/professionals.ts`; this module loads only when the choice opens. */
import rows from './professionals.json'

/**
 * One professional of the sample. Only a name, positions and attributes come
 * from the source; `avatarUrl` and anything else are for the user to add by
 * hand, and are kept as they are.
 */
export const Professional = z.looseObject({
  name: z.string().trim().min(1),
  position: Position,
  otherPositions: z.array(Position).optional(),
  attributes: Attributes,
  /* Any address or path the user puts there by hand. */
  avatarUrl: z.string().trim().min(1).optional(),
})
export type Professional = z.infer<typeof Professional>

/* Parsed once, when this module first loads. */
const professionals: readonly Professional[] = z.array(Professional).parse(rows)

/** The positions someone may filter by: those the sample has, in the enum's order. */
const positions = Position.options.filter((position) =>
  professionals.some((pro) => pro.position === position),
)

/**
 * The sample, best first at their own position, searchable by name and
 * narrowed to one position by a chip. Picking one hands them back whole.
 */
export function ProPicker({ onPick }: { onPick: (pro: Professional) => void }) {
  const intl = useIntl()
  const format = useFormat()
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState<Position>()
  const rated = useMemo(
    () =>
      professionals
        .map((pro) => ({ pro, overall: overallOf(pro.attributes, pro.position) }))
        .sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0)),
    [],
  )
  const needles = needlesOf(query)
  const shown = rated.filter(
    ({ pro }) =>
      (position === undefined || pro.position === position) &&
      needles.every((needle) => normalize(pro.name).includes(needle)),
  )

  return (
    <div className="@container flex min-w-0 flex-col gap-2" data-testid="person-pro-picker">
      <label className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3 focus-within:border-action">
        <Search aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
        <input
          type="search"
          value={query}
          aria-label={intl.formatMessage({ id: 'create.player.pro.search' })}
          placeholder={intl.formatMessage({ id: 'create.player.pro.search.placeholder' })}
          autoComplete="off"
          data-testid="person-pro-search"
          className="min-h-11 w-full min-w-0 bg-transparent text-base text-text outline-none placeholder:text-text-muted md:min-h-10 md:text-sm"
          onChange={(event) => {
            setQuery(event.target.value)
          }}
        />
      </label>
      {/* Sideways on a phone, wrapped once the column is wide. */}
      <div
        role="group"
        aria-label={intl.formatMessage({ id: 'create.player.pro.positions' })}
        className="scroll-strip -mx-3 flex gap-2 overflow-x-auto px-3 @xl:mx-0 @xl:flex-wrap @xl:px-0"
      >
        <Chip
          active={position === undefined}
          data-testid="person-pro-position-all"
          onClick={() => {
            setPosition(undefined)
          }}
        >
          <FormattedMessage id="create.player.pro.allPositions" />
        </Chip>
        {positions.map((each) => (
          <Chip
            key={each}
            active={position === each}
            data-testid={`person-pro-position-${each}`}
            onClick={() => {
              setPosition(position === each ? undefined : each)
            }}
          >
            <span aria-hidden="true">
              <FormattedMessage id={`position.short.${each}`} />
            </span>
            <span className="sr-only">
              <FormattedMessage id={`position.${each}`} />
            </span>
          </Chip>
        ))}
      </div>
      {shown.length === 0 ? (
        <p role="status" className="py-3 text-sm text-text-muted">
          <FormattedMessage id="create.player.pro.none" />
        </p>
      ) : (
        <ul
          className="max-h-80 divide-y divide-border overflow-y-auto overscroll-contain rounded-xl border border-border"
          data-testid="person-pro-list"
        >
          {shown.map(({ pro, overall }) => (
            <li key={pro.name}>
              <button
                type="button"
                className="flex min-h-12 w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-surface-muted focus-visible:bg-surface-muted"
                data-testid="person-pro-option"
                onClick={() => {
                  onPick(pro)
                }}
              >
                <Avatar initials={initials(pro.name)} src={pro.avatarUrl} size="sm" />
                <span className="min-w-0 flex-1 truncate font-semibold">{pro.name}</span>
                <span className="shrink-0 text-sm text-text-muted tabular-nums">
                  {[
                    intl.formatMessage({ id: `position.short.${pro.position}` }),
                    format.score(overall),
                  ].join(dot)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
