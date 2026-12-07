import { datesOf, gamesOutside, matchEdits, type Competition } from '@repo/domain'
import { TriangleAlert } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { useChampionship } from '@/lib/competition/use-championship'
import { cn } from '@/lib/cn'
import { setCompetitionDates } from '@/lib/data'
import { dot, space, versus } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { DatesField, draftOf, parsedDates } from '../../-shared/dates-field'

/** Drawn only while open or closing: closed, the header reads no games for it. */
export function DatesSheet(props: ComponentProps<typeof DatesSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <DatesSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * A championship's start and end, changed from its header (C16.16), saved
 * once from the footer. A change never gives a game another time. The games
 * planned outside the new dates are listed first, with their teams and when
 * they are; the footer then offers to save and send those games back to "sem
 * data" (one command with the dates, one line in the history, and they wait
 * to be scheduled again), or to go back and keep everything. A game already
 * played or in progress is never touched: it blocks the change, and the list
 * says which ones do.
 */
function DatesSheetContent({
  open,
  onOpenChange,
  competition,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  competition: Competition
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const championship = useChampionship(competition)
  const { matches, teams } = championship
  const [draft, setDraft] = useState(() => draftOf(datesOf(competition)))
  const [saving, setSaving] = useState(false)
  const parsed = parsedDates(draft)
  const outside = parsed === undefined ? [] : gamesOutside(competition, parsed, matches)
  const movable = outside.filter((match) =>
    matchEdits(competition, match, championship.played(match)).has('schedule'),
  )
  const blocked = outside.length - movable.length

  function save(): void {
    if (parsed === undefined || blocked > 0) return
    setSaving(true)
    void setCompetitionDates({
      competitionId: competition.id,
      after: parsed,
      unschedule: movable.map((match) => match.id),
    }).then((saved) => {
      setSaving(false)
      if (saved) onOpenChange(false)
    })
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'championship.dates.sheet.title' })}
      testId="dates-sheet"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {outside.length > 0 ? (
            <Button
              variant="ghost"
              disabled={saving}
              data-testid="dates-back"
              onClick={() => {
                onOpenChange(false)
              }}
            >
              <FormattedMessage id="championship.dates.outside.back" />
            </Button>
          ) : null}
          <Button
            pending={saving}
            disabled={parsed === undefined || blocked > 0}
            data-testid="dates-save"
            onClick={save}
          >
            {outside.length > 0 && blocked === 0 ? (
              <FormattedMessage
                id="championship.dates.outside.save"
                values={{ count: movable.length }}
              />
            ) : (
              <FormattedMessage id="championship.dates.save" />
            )}
          </Button>
        </div>
      }
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <DatesField value={draft} onChange={setDraft} testId="dates-sheet-field" />
        {outside.length > 0 ? (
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
          </section>
        ) : null}
      </form>
    </Sheet>
  )
}
