import { type PlayerId, type SessionId } from '@repo/domain'
import { useState, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { saveTally } from '@/lib/data'
import { type SessionPlay } from './use-session-play'
import { nameOf, type Squad } from '../../../-shared/use-squad'

/**
 * The laziest useful record: how many goals the day had and, only if wanted,
 * whose. It is the whole day, so it can never be below what the matches say.
 */
export function TallySheet({
  open,
  onOpenChange,
  sessionId,
  play,
  squad,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionId: SessionId
  play: SessionPlay
  squad: Squad
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'tally.title' })}
      description={intl.formatMessage({ id: 'tally.description' })}
    >
      {open ? (
        <Form
          sessionId={sessionId}
          play={play}
          squad={squad}
          onSaved={() => {
            onOpenChange(false)
          }}
        />
      ) : null}
    </Sheet>
  )
}

function Form({
  sessionId,
  play,
  squad,
  onSaved,
}: {
  sessionId: SessionId
  play: SessionPlay
  squad: Squad
  onSaved: () => void
}) {
  const intl = useIntl()
  const formId = useId()
  const { day, tally } = play
  const [byPlayer, setByPlayer] = useState<ReadonlyMap<PlayerId, number>>(
    () => new Map(day.scorers.map((row) => [row.playerId, row.goals])),
  )
  const [chosenTotal, setChosenTotal] = useState<number>(day.goals)
  const [naming, setNaming] = useState((tally?.scorers.length ?? 0) > 0)
  const [saving, setSaving] = useState(false)

  const named = [...byPlayer.values()].reduce((sum, goals) => sum + goals, 0)
  /* Adding a scorer can raise the total; it can never be under what is already known. */
  const least = Math.max(named, day.goalsInMatches)
  const total = Math.max(chosenTotal, least)

  const listed = [
    ...squad.poolIds,
    ...day.scorers.map((row) => row.playerId).filter((id) => !squad.poolIds.includes(id)),
  ]

  return (
    <form
      id={formId}
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        setSaving(true)
        void saveTally({
          sessionId,
          totalGoals: total,
          scorers: [...byPlayer].flatMap(([playerId, goals]) =>
            goals > 0 ? [{ playerId, goals }] : [],
          ),
        }).then((saved) => {
          setSaving(false)
          if (saved) onSaved()
        })
      }}
    >
      <Stepper
        label={intl.formatMessage({ id: 'tally.total' })}
        decreaseLabel={intl.formatMessage({ id: 'tally.total.less' })}
        increaseLabel={intl.formatMessage({ id: 'tally.total.more' })}
        min={least}
        max={500}
        value={total}
        testId="tally-total"
        onValueChange={setChosenTotal}
      />
      <Button
        variant="secondary"
        aria-expanded={naming}
        data-testid="tally-scorers"
        onClick={() => {
          setNaming(!naming)
        }}
      >
        <FormattedMessage id="tally.scorers" />
      </Button>
      {naming ? (
        <ul className="divide-y divide-border">
          {listed.map((id) => {
            const name = nameOf(squad, id)
            return (
              <li key={id}>
                <Stepper
                  label={name}
                  decreaseLabel={intl.formatMessage({ id: 'tally.player.less' }, { name })}
                  increaseLabel={intl.formatMessage({ id: 'tally.player.more' }, { name })}
                  min={day.scorersInMatches.get(id) ?? 0}
                  max={100}
                  value={byPlayer.get(id) ?? 0}
                  testId={`tally-${id}`}
                  onValueChange={(goals) => {
                    setByPlayer(new Map(byPlayer).set(id, goals))
                  }}
                />
              </li>
            )
          })}
        </ul>
      ) : null}
      <SheetFooter>
        <Button type="submit" form={formId} fullWidth pending={saving} data-testid="tally-save">
          <FormattedMessage id="tally.save" />
        </Button>
      </SheetFooter>
    </form>
  )
}
