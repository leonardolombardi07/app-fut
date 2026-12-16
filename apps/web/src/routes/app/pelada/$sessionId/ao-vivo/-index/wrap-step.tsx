import { billingOf, courtSplit, effectiveEntries, type Group } from '@repo/domain'
import { ClipboardList, Hash, Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  chargeDropIns,
  finishSession,
  splitCourt,
  useDayLedger,
  useMemberships,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { DayTableCard } from '../../-shared/day-table'
import { useSessionMediaScope } from '../../-shared/media-scope'
import { ReviewList } from '../../-shared/review/review-list'
import { useSessionReview } from '../../-shared/review/use-session-review'
import { useRecording } from '../../-shared/recording/use-recording'
import { NewMatchWay, Shortcut, shortcutClass } from '../../-shared/recording/ways'
import { useTeamPages } from '../../-shared/team-link'
import { type SessionDay } from '../../-shared/use-session-day'
import { useLineMedia } from '../../../../-shared/media/line-media'
import { ReviewSummary } from '../../../../-shared/review/review-summary'
import { buzz } from '../../../../-shared/match/buzz'
import { CourtCostSheet } from './court-cost-sheet'
import { CourtSplitPreview } from './court-split-preview'
import { DayMatches } from './day-matches'

/** Step 4: the organizer checks what was logged while everyone is still around to ask. */
export function WrapStep({
  day,
  group,
  onPresence,
  onFinished,
}: {
  day: SessionDay
  group: Group
  onPresence: () => void
  onFinished: () => void
}) {
  const { session, roster, play } = day
  const sessionId = session.id
  const intl = useIntl()
  const review = useSessionReview(session, play, roster, true)
  const lineMedia = useLineMedia(useSessionMediaScope(session, play))
  const format = useFormat()
  const memberships = useMemberships(group.id)
  const teamPages = useTeamPages(session)
  const [charged, setCharged] = useState(false)
  const [split, setSplit] = useState(false)
  const [pricing, setPricing] = useState(false)
  const viewer = useViewer().playerId
  const ledger = useDayLedger(group.id, sessionId, viewer)
  /* Once the court expense stands in the caixa it is the record: the value is not edited here. */
  const recorded = useMemo(
    () =>
      effectiveEntries(ledger).some(
        (entry) =>
          entry.kind === 'expense' && entry.category === 'court' && entry.sessionId === sessionId,
      ),
    [ledger, sessionId],
  )
  const mayPrice = day.can('session.manage') && session.status !== 'cancelled' && !recorded
  const presentIds = useMemo(
    () =>
      roster.confirmed
        .filter((attendance) => attendance.present !== false)
        .map((attendance) => attendance.playerId),
    [roster.confirmed],
  )
  const present = presentIds.length
  /* The same rule the caixa applies when the split is recorded: `courtSplit`. */
  const courtShares = useMemo(() => {
    const byPlayer = new Map(memberships.map((row) => [row.playerId, row]))
    return courtSplit(session.courtCost, presentIds, (playerId) => byPlayer.get(playerId))
  }, [memberships, presentIds, session.courtCost])

  const finished = play.matches.filter((match) => match.status === 'finished')
  const playing = play.matches.some((match) => match.status === 'live')
  const recording = useRecording(day)
  const dropIns = useMemo(() => {
    const billing = new Set(
      memberships.filter((m) => billingOf(m) === 'dropIn').map((m) => m.playerId),
    )
    return roster.confirmed.filter(
      (attendance) => attendance.present !== false && billing.has(attendance.playerId),
    ).length
  }, [memberships, roster.confirmed])

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
      <h2 className="font-display text-4xl leading-none uppercase">
        <FormattedMessage id="wrap.title" />
      </h2>

      <section
        className="flex flex-col gap-3"
        aria-labelledby="wrap-review"
        data-testid="wrap-review"
      >
        <h3
          id="wrap-review"
          className="text-sm font-semibold tracking-wide text-text-muted uppercase"
        >
          <FormattedMessage id="dataReview.day.title" />
        </h3>
        <ReviewSummary
          review={review}
          lead={intl.formatMessage({ id: 'dataReview.lead.session' })}
        />
        <ReviewList day={day} review={review} onPresence={onPresence} />
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="dataReview.day.matches" />
        </h3>
        {finished.length === 0 ? (
          <p className="text-text-muted">
            <FormattedMessage id="wrap.noMatches" />
          </p>
        ) : (
          <div data-testid="wrap-matches">
            <DayMatches day={day} onAttach={lineMedia.onAttach} />
          </div>
        )}
        {lineMedia.sheet}
      </section>

      <DayTableCard table={play.table} sessionId={sessionId} pages={teamPages} />
      {/* Outlined: finishing the day is this step's filled button. */}
      <section className="@container flex flex-col gap-2" data-testid="wrap-record">
        <NewMatchWay onClick={recording.match} quiet />
        <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2">
          <button
            type="button"
            data-testid="wrap-result"
            className={shortcutClass}
            onClick={recording.result}
          >
            <Shortcut icon={ClipboardList} titleId="matches.way.result" />
          </button>
          <button
            type="button"
            data-testid="wrap-tally"
            className={shortcutClass}
            onClick={recording.tally}
          >
            <Shortcut icon={Hash} titleId="matches.way.tally" />
          </button>
        </div>
        {recording.sheets}
      </section>

      {/* Money: base register, even on the board. */}
      <Card className="@container flex flex-col gap-2">
        <p className="font-semibold">
          <FormattedMessage id="wrap.split.title" />
        </p>
        {recorded ? (
          <p className="text-sm text-text-muted" data-testid="wrap-split-recorded">
            <FormattedMessage
              id="wrap.split.recorded"
              values={{ cost: format.money(session.courtCost) }}
            />
          </p>
        ) : session.courtCost <= 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="wrap.split.none" />
          </p>
        ) : present === 0 ? (
          <p className="text-sm text-text-muted">{format.money(session.courtCost)}</p>
        ) : (
          <CourtSplitPreview session={session} split={courtShares} squad={day.squad} />
        )}
        <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2">
          {mayPrice ? (
            <Button
              variant="ghost"
              data-testid="wrap-split-edit"
              onClick={() => {
                setPricing(true)
              }}
            >
              <Pencil aria-hidden="true" className="size-4" />
              <FormattedMessage id={session.courtCost > 0 ? 'wrap.split.edit' : 'wrap.split.set'} />
            </Button>
          ) : null}
          {!recorded && session.courtCost > 0 && present > 0 ? (
            <Button
              variant="secondary"
              disabled={split}
              data-testid="wrap-split"
              onClick={() => {
                void splitCourt({ sessionId }).then((applied) => {
                  if (applied) setSplit(true)
                })
              }}
            >
              {split ? (
                <FormattedMessage id="wrap.split.done" />
              ) : (
                <FormattedMessage id="wrap.split.action" />
              )}
            </Button>
          ) : null}
        </div>
        {mayPrice ? (
          <CourtCostSheet
            open={pricing}
            onOpenChange={setPricing}
            session={session}
            present={present}
          />
        ) : null}
      </Card>

      <Card className="flex flex-col gap-2">
        <p className="font-semibold">
          <FormattedMessage id="wrap.charge.title" />
        </p>
        {dropIns === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="wrap.charge.none" />
          </p>
        ) : (
          <>
            <p className="text-sm text-text-muted">
              <FormattedMessage
                id="wrap.charge.description"
                values={{ count: dropIns, amount: format.money(group.dropInFee) }}
              />
            </p>
            <Button
              variant="secondary"
              disabled={charged}
              data-testid="wrap-charge"
              onClick={() => {
                void chargeDropIns({ sessionId }).then((applied) => {
                  if (applied) setCharged(true)
                })
              }}
            >
              {charged ? (
                <FormattedMessage id="wrap.charge.done" />
              ) : (
                <FormattedMessage id="wrap.charge.action" />
              )}
            </Button>
          </>
        )}
      </Card>

      <Button
        size="court"
        fullWidth
        data-testid="wrap-finish"
        disabled={playing}
        onClick={() => {
          buzz([60, 40, 60, 40, 120])
          void finishSession({ sessionId }).then((applied) => {
            if (applied) onFinished()
          })
        }}
      >
        <FormattedMessage id="wrap.finish" />
      </Button>
      <p className="text-center text-sm text-text-muted">
        {intl.formatMessage({ id: playing ? 'wrap.finishBlocked' : 'wrap.finishHint' })}
      </p>
    </div>
  )
}
