import { planOf, type CompetitionId, type Match } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { planGames } from '@/lib/data'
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
  competitionId,
  match,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  competitionId: CompetitionId
  match: Match
}) {
  const intl = useIntl()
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

  function save(): void {
    setTried(true)
    if (at === undefined) return
    if (at === match.scheduledAt) {
      onOpenChange(false)
      return
    }
    setSaving(true)
    void planGames({
      competitionId,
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
          error={
            tried && at === undefined ? intl.formatMessage({ id: 'game.date.missing' }) : undefined
          }
        />
      </form>
    </Sheet>
  )
}
