import { type CompetitionId, type DayStats, type GroupId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { DayClock } from './day-clocks'
import { DayBody, DayFacts, DayFooter, DayHeading, DayIcon } from './day-panel'
import { SideView } from '../side-view'
import { dayKey, occasionLink, opensOccasion, type ClosedDays } from './occasion'

/** Which group's clock a day is on, on a list across groups (`DayClock`). */
function clockKeys(day: DayStats): { groupId: GroupId | undefined; competitionId?: CompetitionId } {
  return day.occasion.kind === 'session'
    ? { groupId: day.session?.groupId }
    : { groupId: undefined, competitionId: day.occasion.competitionId }
}

const cardClass = 'flex items-start gap-3 rounded-2xl border border-border bg-surface p-4'

function CardBody({ day, outside = false }: { day: DayStats; outside?: boolean }) {
  return (
    <>
      <DayIcon day={day} className="mt-0.5 size-5 shrink-0 text-text-muted" />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="truncate text-lg leading-tight font-semibold first-letter:uppercase">
          <DayHeading day={day} />
        </span>
        <DayFacts day={day} />
        {outside ? (
          <span className="text-sm text-text-muted" data-testid="stats-days-panel-outside">
            <FormattedMessage id="stats.day.outside" />
          </span>
        ) : null}
      </span>
    </>
  )
}

/**
 * One day, opened in this panel; still a link to the day's page for a new tab.
 * A day of a group the viewer is not in is shown and opens nothing.
 */
function DayCard({ day, opens, onOpen }: { day: DayStats; opens: boolean; onOpen: () => void }) {
  if (!opens) {
    return (
      <li className="min-w-0">
        <div data-testid="stats-days-panel-day" data-outside="" className={cardClass}>
          <CardBody day={day} outside />
        </div>
      </li>
    )
  }
  return (
    <li className="min-w-0">
      <Link
        {...occasionLink(day.occasion)}
        data-testid="stats-days-panel-day"
        onClick={(event) => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          onOpen()
        }}
        className={cn(
          cardClass,
          'transition-colors hover:border-text-muted focus-visible:outline-2 focus-visible:outline-action',
        )}
      >
        <CardBody day={day} />
      </Link>
    </li>
  )
}

/** The days behind a number of the stats, beside them so the numbers stay in view. */
export function DaysPanel({
  days,
  title,
  periodLabel,
  closedDays,
  onClose,
}: {
  days: readonly DayStats[]
  /** What was pressed; "Dias de pelada" by default. */
  title?: string
  periodLabel: string | undefined
  /** A career's days of groups the person is not in: listed, never opened. */
  closedDays?: ClosedDays | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const [open, setOpen] = useState<DayStats>()
  const newest = [...days].sort((a, b) => (b.startsAt ?? '').localeCompare(a.startsAt ?? ''))
  /* One panel for the list and a day picked from it: picking one never redraws the panel. */
  const kicker =
    open === undefined
      ? periodLabel
      : open.startsAt === null
        ? undefined
        : format.shortDay(open.startsAt)
  return (
    <SideView
      title={
        open === undefined
          ? (title ?? intl.formatMessage({ id: 'stats.tile.days' }))
          : intl.formatMessage({ id: 'stats.dayPanel.title' })
      }
      {...(kicker === undefined ? {} : { kicker })}
      onClose={onClose}
      testId={open === undefined ? 'stats-days-panel' : 'stats-day-panel'}
      {...(open === undefined
        ? {}
        : {
            back: {
              label: intl.formatMessage({ id: 'stats.dayPanel.back' }),
              onBack: () => {
                setOpen(undefined)
              },
            },
            footer: <DayFooter day={open} />,
          })}
    >
      {open === undefined ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-text-muted">
            <FormattedMessage id="stats.days.panel.count" values={{ count: days.length }} />
          </p>
          <ul className="flex flex-col gap-2">
            {newest.map((day) => (
              <DayClock key={dayKey(day)} {...clockKeys(day)}>
                <DayCard
                  day={day}
                  opens={opensOccasion(day.occasion, closedDays)}
                  onOpen={() => {
                    setOpen(day)
                  }}
                />
              </DayClock>
            ))}
          </ul>
        </div>
      ) : (
        <DayClock {...clockKeys(open)}>
          <DayBody key={dayKey(open)} day={open} />
        </DayClock>
      )}
    </SideView>
  )
}
