import {
  allowedGameDays,
  gameDayProblem,
  planOf,
  type Competition,
  type Match,
} from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { planGames } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { fromLocal, localDay, localTime } from '@/lib/local-time'
import { GameDateFields, type GameDateDraft } from '../../../-shared/game-date-fields'

/**
 * The date and time of a game, and nothing else (C13.8): apart from the
 * game's plan and from starting it, so moving a game never sits beside
 * playing it. Saved once from the footer; a date set clears a postponement.
 * Mount it only while open (`WhileOpen`), so each opening starts from the
 * game's date as it is.
 */
export function DateSheet({
  open,
  onOpenChange,
  competition,
  match,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Its start and end limit the day (C13.13). */
  competition: Competition
  match: Match
}) {
  const intl = useIntl()
  const format = useFormat()
  const [draft, setDraft] = useState<GameDateDraft>(() =>
    match.scheduledAt === undefined
      ? { day: '', time: '' }
      : {
          day: localDay(new Date(match.scheduledAt)),
          time: localTime(new Date(match.scheduledAt)),
        },
  )
  const [saving, setSaving] = useState(false)
  const [tried, setTried] = useState(false)
  const at = fromLocal(draft.day, draft.time)
  const allowed = allowedGameDays(competition)
  const outside = draft.day !== '' && gameDayProblem(competition, draft.day) !== undefined

  function save(): void {
    setTried(true)
    if (at === undefined || outside) return
    if (at === match.scheduledAt) {
      onOpenChange(false)
      return
    }
    setSaving(true)
    void planGames({
      competitionId: competition.id,
      plans: [{ matchId: match.id, after: { ...planOf(match), scheduledAt: at, postponed: null } }],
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
      title={intl.formatMessage({ id: 'game.date.title' })}
      testId="game-date-sheet"
      footer={
        <Button fullWidth pending={saving} data-testid="game-date-save" onClick={save}>
          <FormattedMessage id="game.date.save" />
        </Button>
      }
    >
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <GameDateFields
          value={draft}
          onChange={setDraft}
          help={intl.formatMessage({ id: 'game.date.help' })}
          min={allowed.min}
          max={allowed.max}
          error={
            outside
              ? intl.formatMessage(
                  { id: 'championship.dates.dayOutside' },
                  {
                    start: format.date(`${allowed.min}T12:00:00`),
                    end: format.date(`${allowed.max}T12:00:00`),
                  },
                )
              : tried && at === undefined
                ? intl.formatMessage({ id: 'game.date.missing' })
                : undefined
          }
        />
      </form>
    </Sheet>
  )
}
