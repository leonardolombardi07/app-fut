import { FormattedMessage, useIntl } from 'react-intl'
import { Popover } from '@/components/ui/popover'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, space, unknownValue } from '@/lib/punctuation'
import { levelOfPeople, strengthOf } from './team-board/board-state'
import { type Squad } from './use-squad'

/**
 * Whose average it is: a pelada's confirmed, a championship's signed up.
 * The squad's pool is those people.
 */
export type LevelOf = 'session' | 'championship'

/** The title of the level's card and sheet. */
export function useLevelTitle(of: LevelOf): string {
  const intl = useIntl()
  return of === 'session'
    ? intl.formatMessage({ id: 'session.level' })
    : intl.formatMessage({ id: 'championship.level' })
}

/** The average level of a hub's people, beside its title; its card opens on hover or tap. */
export function HubLevel({ squad, of }: { squad: Squad; of: LevelOf }) {
  const title = useLevelTitle(of)
  const { level, shown } = useLevel(squad)
  return (
    <Popover
      openOnHover
      className="w-72"
      title={title}
      trigger={
        /* The chip stays small; the button around it is as big as a thumb on a phone. */
        <button
          type="button"
          data-testid={`${of}-level`}
          className="flex min-h-11 shrink-0 cursor-pointer items-center px-1 sm:min-h-9"
        >
          <span
            className={cn(
              'flex h-7 min-w-9 items-center justify-center rounded-md border px-1.5 text-xs font-bold tabular-nums',
              level.average === null
                ? 'border-dashed border-border'
                : 'border-transparent bg-linear-to-br from-rating-from to-rating-to text-on-rating',
            )}
          >
            <span className="sr-only">
              {title}
              {space}
            </span>
            {shown}
          </span>
        </button>
      }
    >
      <LevelCard squad={squad} of={of} />
    </Popover>
  )
}

/** The average level, and how it is shown: a dash while there is nobody to count. */
export function useLevel(squad: Squad): {
  level: ReturnType<typeof levelOfPeople>
  shown: string
} {
  const format = useFormat()
  const level = levelOfPeople(squad.poolIds, squad)
  return { level, shown: level.average === null ? unknownValue : format.average(level.average) }
}

/** Beside the chip on a wide header, in a sheet from the "..." menu where the header is narrow. */
export function LevelCard({ squad, of }: { squad: Squad; of: LevelOf }) {
  const intl = useIntl()
  const format = useFormat()
  const ids = squad.poolIds
  const { level, shown } = useLevel(squad)
  const groups = strengthOf(ids, squad)
  return (
    <div className="flex flex-col gap-3" data-testid={`${of}-level-card`}>
      <p className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-text-muted">
          {of === 'session' ? (
            <FormattedMessage id="session.level.count" values={{ count: ids.length }} />
          ) : (
            <FormattedMessage id="championship.level.count" values={{ count: ids.length }} />
          )}
          {level.unknown === 0 ? null : (
            <>
              {dot}
              <FormattedMessage id="session.level.unknown" values={{ count: level.unknown }} />
            </>
          )}
        </span>
        <span className="font-display text-2xl leading-none tabular-nums">{shown}</span>
      </p>
      <dl className="grid grid-cols-3 gap-x-4 gap-y-1">
        {groups.map(({ group, value }) => (
          <div key={group} className="flex items-baseline justify-between gap-2">
            <dt className="text-xs font-semibold text-text-muted uppercase">
              <abbr
                title={intl.formatMessage({ id: `attribute.group.${group}` })}
                className="no-underline"
              >
                <FormattedMessage id={`attribute.short.${group}`} />
              </abbr>
            </dt>
            <dd className="font-semibold tabular-nums">{format.score(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
