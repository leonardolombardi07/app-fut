import { datesOf, gamesOutside } from '@repo/domain'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { setCompetitionDates } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { DatesField, draftOf, parsedDates, type DatesDraft } from '../../../-shared/dates-field'

/**
 * When the championship starts and ends, edited live: sent when a field is
 * left and the dates are whole. Dates that would leave a planned game outside
 * are not sent from here: the header's dates sheet lists them and asks what to do.
 */
export function Dates({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const { competition, matches } = championship
  const stored = datesOf(competition)
  /* What is being typed; absent, the stored dates, which follow any other device. */
  const [draft, setDraft] = useState<DatesDraft>()
  const [outside, setOutside] = useState(0)
  const value = draft ?? draftOf(stored)

  function commit(): void {
    const parsed = parsedDates(value)
    if (parsed === undefined) return
    const games = gamesOutside(competition, parsed, matches).length
    setOutside(games)
    if (games > 0) return
    void setCompetitionDates({ competitionId: competition.id, after: parsed }).then(() => {
      setDraft(undefined)
    })
  }

  return (
    <DatesField
      value={value}
      testId="rules-dates"
      onChange={(next) => {
        setDraft(next)
        setOutside(0)
      }}
      onCommit={commit}
      {...(outside > 0
        ? { error: intl.formatMessage({ id: 'championship.dates.outside' }, { count: outside }) }
        : {})}
    />
  )
}
