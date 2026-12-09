import { datesOf, gamesOutside, matchEdits } from '@repo/domain'
import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { type Championship } from '@/lib/competition/use-championship'
import { cn } from '@/lib/cn'
import { setCompetitionDates } from '@/lib/data'
import { dot, space, versus } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { DatesField, draftOf, parsedDates, type DatesDraft } from '../../../-shared/dates-field'

/**
 * Edited live: dates that leave no game outside are sent as a box is left. A
 * change never moves a game: those planned outside the new dates are listed,
 * and the organizer either sends them back to "sem data" with the same
 * command or keeps them; one played or in progress outside blocks the change
 * (architecture.md 11 "Scheduling").
 */
export function DatesTab({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { competition, matches, teams } = championship
  /* What is being typed; absent, the stored dates, which follow any other device. */
  const [draft, setDraft] = useState<DatesDraft>()
  const [asking, setAsking] = useState(false)
  const [saving, setSaving] = useState(false)
  const value = draft ?? draftOf(datesOf(competition))
  const parsed = draft === undefined ? undefined : parsedDates(draft)
  const outside = parsed === undefined ? [] : gamesOutside(competition, parsed, matches)
  const movable = outside.filter((match) =>
    matchEdits(competition, match, championship.played(match)).has('schedule'),
  )
  const blocked = outside.length - movable.length

  function send(unschedule: boolean): void {
    if (parsed === undefined) return
    setSaving(true)
    void setCompetitionDates({
      competitionId: competition.id,
      after: parsed,
      ...(unschedule ? { unschedule: movable.map((match) => match.id) } : {}),
    }).then((saved) => {
      setSaving(false)
      if (saved) {
        setAsking(false)
        setDraft((current) => (current === draft ? undefined : current))
      }
    })
  }

  function commit(): void {
    if (parsed === undefined) return
    if (outside.length > 0) {
      setAsking(true)
      return
    }
    send(false)
  }

  return (
    <div className="@container flex flex-col gap-4">
      <DatesField
        value={value}
        testId="championship-settings-dates"
        onChange={(next) => {
          setDraft(next)
          setAsking(false)
        }}
        onCommit={commit}
      />
      {asking && outside.length > 0 ? (
        <section
          className="flex flex-col gap-2 rounded-xl border border-warning p-3 text-sm"
          data-testid="dates-outside"
        >
          <p role="alert" className="flex items-start gap-2 font-semibold text-warning">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              {blocked > 0 ? (
                <FormattedMessage
                  id="championship.dates.outside.blocked"
                  values={{ count: blocked }}
                />
              ) : (
                <FormattedMessage
                  id="championship.dates.outside.warn"
                  values={{ count: movable.length }}
                />
              )}
            </span>
          </p>
          <ul className="flex flex-col divide-y divide-border">
            {/* The ones that block come first: they are what has to change. */}
            {[...outside]
              .sort((a, b) => Number(movable.includes(a)) - Number(movable.includes(b)))
              .map((match) => {
                const stops = !movable.includes(match)
                return (
                  <li key={match.id} className="flex min-h-11 flex-col justify-center py-1">
                    <span className="truncate font-semibold">
                      {[
                        teamNameById(teamName, teams, match.homeTeamId),
                        versus,
                        teamNameById(teamName, teams, match.awayTeamId),
                      ].join(space)}
                    </span>
                    <span className={cn('text-xs', stops ? 'text-danger' : 'text-text-muted')}>
                      {match.scheduledAt === undefined
                        ? null
                        : intl.formatDate(match.scheduledAt, {
                            timeZone: competition.timeZone,
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                      {stops ? (
                        <>
                          {dot}
                          <FormattedMessage
                            id={
                              match.status === 'live'
                                ? 'championship.dates.outside.liveTag'
                                : 'championship.dates.outside.playedTag'
                            }
                          />
                        </>
                      ) : null}
                    </span>
                  </li>
                )
              })}
          </ul>
          {/*
            Stacked while narrow, the way back last, nearest the thumb; side by side once the
            sheet's column fits both labels (by its width, not the window's: the sheet is narrow
            on a wide screen).
          */}
          <div className="flex flex-col-reverse gap-2 pt-1 @lg:flex-row @lg:justify-end">
            <Button
              variant="ghost"
              disabled={saving}
              data-testid="dates-back"
              onClick={() => {
                setDraft(undefined)
                setAsking(false)
              }}
            >
              <FormattedMessage id="championship.dates.outside.back" />
            </Button>
            {blocked > 0 ? null : (
              <Button
                pending={saving}
                data-testid="dates-save"
                onClick={() => {
                  send(true)
                }}
              >
                <FormattedMessage
                  id="championship.dates.outside.save"
                  values={{ count: movable.length }}
                />
              </Button>
            )}
          </div>
        </section>
      ) : null}
    </div>
  )
}
