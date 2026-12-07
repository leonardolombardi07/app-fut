import { FormattedMessage, useIntl } from 'react-intl'
import { Popover } from '@/components/ui/popover'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, space, unknownValue } from '@/lib/punctuation'
import { levelOfPeople, strengthOf } from '../../../-shared/team-board/board-state'
import { type Squad } from '../../../-shared/use-squad'

/**
 * The confirmed players' average level in the pelada's header, as a team's
 * badge on the board shows its own: who is coming tells how strong the day
 * will be. Resting a pointer on it (or tapping it) shows the strength per
 * group of attributes. Read from the screen's squad, so the group's insights
 * stay computed once per screen.
 */
export function SessionLevel({ squad }: { squad: Squad }) {
  const intl = useIntl()
  const { level, shown } = useLevel(squad)
  return (
    <Popover
      openOnHover
      className="w-72"
      title={intl.formatMessage({ id: 'session.level' })}
      trigger={
        /* The chip stays small; the button around it is as big as a thumb on a phone. */
        <button
          type="button"
          data-testid="session-level"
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
              <FormattedMessage id="session.level" />
              {space}
            </span>
            {shown}
          </span>
        </button>
      }
    >
      <LevelCard squad={squad} />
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

/**
 * The level in full: how many it counts and the strength per group of
 * attributes. Beside the chip on a wide header, in a sheet from the "..."
 * menu where the header is narrow.
 */
export function LevelCard({ squad }: { squad: Squad }) {
  const intl = useIntl()
  const format = useFormat()
  const ids = squad.poolIds
  const { level, shown } = useLevel(squad)
  const groups = strengthOf(ids, squad)
  return (
    <div className="flex flex-col gap-3" data-testid="session-level-card">
      <p className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-text-muted">
          <FormattedMessage id="session.level.count" values={{ count: ids.length }} />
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
