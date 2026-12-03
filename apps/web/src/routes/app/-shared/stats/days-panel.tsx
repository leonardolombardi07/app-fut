import { type DayStats } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { useFormat } from '@/lib/format'
import { DayBody, DayFacts, DayFooter, DayHeading, DayIcon } from './day-panel'
import { SideView } from '../side-view'
import { dayKey, occasionLink } from './occasion'

/**
 * One day in the list, in the family of the cards on the Peladas page: the
 * same icon, title and facts, smaller and without the areas. The whole card
 * opens the day in this panel; it stays a link to the pelada.
 */
function DayCard({ day, onOpen }: { day: DayStats; onOpen: () => void }) {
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
        className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-text-muted focus-visible:outline-2 focus-visible:outline-action"
      >
        <DayIcon day={day} className="mt-0.5 size-5 shrink-0 text-text-muted" />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="truncate text-lg leading-tight font-semibold first-letter:uppercase">
            <DayHeading day={day} />
          </span>
          <DayFacts day={day} />
        </span>
      </Link>
    </li>
  )
}

/**
 * The days behind a number of the stats ("Dias de jogo", "Jogos", "Bola
 * rolando"): newest first, each opening the day here, with the way back.
 * Opened beside the stats, so the numbers stay in view.
 */
export function DaysPanel({
  days,
  title,
  periodLabel,
  onClose,
}: {
  days: readonly DayStats[]
  /** What was pressed; "Dias de jogo" by default. */
  title?: string
  periodLabel: string | undefined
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
              <DayCard
                key={dayKey(day)}
                day={day}
                onOpen={() => {
                  setOpen(day)
                }}
              />
            ))}
          </ul>
        </div>
      ) : (
        <DayBody key={dayKey(open)} day={open} />
      )}
    </SideView>
  )
}
