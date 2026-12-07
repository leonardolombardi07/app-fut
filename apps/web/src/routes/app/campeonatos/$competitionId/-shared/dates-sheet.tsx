import { datesOf, gamesOutside, matchEdits, planOf, type Competition } from '@repo/domain'
import { CalendarClock, CalendarX2, TriangleAlert } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { useChampionship } from '@/lib/competition/use-championship'
import { planGames, setCompetitionDates } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot, space, versus } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { DatesField, draftOf, parsedDates } from '../../-shared/dates-field'
import { useGameSheets } from './game-menu'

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
 * once from the footer. Games already planned outside the new dates are
 * never moved by the change: they are listed, and it waits until each was
 * rescheduled here or all were postponed with the button under the list. A
 * game already played cannot move, so the dates have to keep it inside.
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
  const format = useFormat()
  const teamName = useTeamName()
  const championship = useChampionship(competition)
  const { matches, teams } = championship
  const gameSheets = useGameSheets(championship)
  const [draft, setDraft] = useState(() => draftOf(datesOf(competition)))
  const [saving, setSaving] = useState(false)
  const parsed = parsedDates(draft)
  const outside = parsed === undefined ? [] : gamesOutside(competition, parsed, matches)
  const movable = outside.filter((match) =>
    matchEdits(competition, match, championship.played(match)).has('schedule'),
  )
  const played = outside.length - movable.length

  function save(): void {
    if (parsed === undefined || outside.length > 0) return
    setSaving(true)
    void setCompetitionDates({ competitionId: competition.id, after: parsed }).then((saved) => {
      setSaving(false)
      if (saved) onOpenChange(false)
    })
  }

  /* Asked for by name, never done by the save: the games lose their date and wait as postponed. */
  async function postpone(): Promise<void> {
    setSaving(true)
    const plans = movable.map((match) => ({
      matchId: match.id,
      after: { ...planOf(match), scheduledAt: null, postponed: 'other' as const },
    }))
    /* `planMatches` takes 200 games at once. */
    let ok = true
    for (let start = 0; ok && start < plans.length; start += 200) {
      ok = await planGames({
        competitionId: competition.id,
        plans: plans.slice(start, start + 200),
      })
    }
    setSaving(false)
  }

  return (
    <>
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={open}
        onOpenChange={onOpenChange}
        title={intl.formatMessage({ id: 'championship.dates.sheet.title' })}
        testId="dates-sheet"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {movable.length > 0 ? (
              <Button
                variant="ghost"
                disabled={saving}
                data-testid="dates-postpone"
                onClick={() => {
                  void postpone()
                }}
              >
                <CalendarX2 aria-hidden="true" className="size-4" />
                <FormattedMessage
                  id="championship.dates.outside.postpone"
                  values={{ count: movable.length }}
                />
              </Button>
            ) : null}
            <Button
              pending={saving}
              disabled={parsed === undefined || outside.length > 0}
              data-testid="dates-save"
              onClick={save}
            >
              <FormattedMessage id="championship.dates.save" />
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
                  <FormattedMessage
                    id="championship.dates.outside"
                    values={{ count: outside.length }}
                  />
                  {played > 0 ? (
                    <>
                      {space}
                      <FormattedMessage
                        id="championship.dates.outside.played"
                        values={{ count: played }}
                      />
                    </>
                  ) : null}
                </span>
              </p>
              <ul className="flex flex-col divide-y divide-border">
                {outside.map((match) => {
                  const game = [
                    teamNameById(teamName, teams, match.homeTeamId),
                    versus,
                    teamNameById(teamName, teams, match.awayTeamId),
                  ].join(space)
                  const at = match.scheduledAt
                  return (
                    <li key={match.id} className="flex min-h-11 items-center gap-2 py-1">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-semibold">{game}</span>
                        <span className="truncate text-xs text-text-muted">
                          {at === undefined
                            ? null
                            : [format.shortDay(at), format.time(at)].join(dot)}
                          {movable.includes(match) ? null : (
                            <>
                              {dot}
                              <FormattedMessage id="championship.dates.outside.playedTag" />
                            </>
                          )}
                        </span>
                      </span>
                      {movable.includes(match) ? (
                        <IconButton
                          label={intl.formatMessage({ id: 'schedule.auto.adjust' }, { game })}
                          data-testid="dates-outside-reschedule"
                          onClick={() => {
                            gameSheets.schedule(match)
                          }}
                        >
                          <CalendarClock aria-hidden="true" />
                        </IconButton>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
        </form>
      </Sheet>
      {gameSheets.sheets}
    </>
  )
}
