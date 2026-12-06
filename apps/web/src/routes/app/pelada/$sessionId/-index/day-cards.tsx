import {
  matchResultOf,
  balances as balancesOf,
  calendarDay,
  defaultLedgerSettings,
  effectiveEntries,
  ledgerAccess,
  paidCharges,
  Markdown,
  maxMarkdownLength,
  plainTextOf,
  sideStart,
  squadOf,
  type PreviewSide,
  type Session,
  type SessionId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { ChevronDown, ChevronRight, Pencil, Receipt } from 'lucide-react'
import { Suspense, useId, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldHelp } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { MarkdownText } from '@/components/ui/markdown'
import { setSessionDescription, useGroup, useLedger, useStanding, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { onDemand } from '@/lib/on-demand'
import { Tile } from '../../../-shared/ledger/balances'
import { entriesIn, noFilters, type Filters } from '../../../-shared/ledger/filters'
import { visibleTo } from '../../../-shared/ledger/model'
import { viewTotals } from '../../../-shared/ledger/totals'
import { MatchRow } from '../-shared/match-row'
import { StripClock } from '../../../-shared/match/strip-clock'
import { useLiveMatchUp } from '../-shared/match-up/use-live-match-up'
import { DayStrip, type StripSide } from '../-shared/next-match/day-strip'
import { NextStep } from '../-shared/next-match/next-step'
import { pickableMatches } from '../-shared/recording/match-picker-sheet'
import { type TeamPages } from '../-shared/team-link'
import { type SessionDay } from '../-shared/use-session-day'
import { type SessionPlay } from '../-shared/use-session-play'
import { QuickExpense } from './quick-expense'

/*
 * The overview's cards: a glance at each area of the pelada and the way into
 * it. Each reads the same projection as its area, so the two never disagree.
 */

const shownMatches = 4

const areas = {
  matches: '/app/pelada/$sessionId/partidas',
  teams: '/app/pelada/$sessionId/times',
  stats: '/app/pelada/$sessionId/estatisticas',
  ledger: '/app/pelada/$sessionId/caixa',
} as const

/** The way from a card into its area: a whole row to tap, at the card's foot. */
export function AreaLink({
  area,
  sessionId,
  children,
}: {
  area: keyof typeof areas
  sessionId: SessionId
  children: ReactNode
}) {
  return (
    <Link
      to={areas[area]}
      params={{ sessionId }}
      data-testid={`overview-${area}`}
      className="-mx-2 -mb-2 flex min-h-11 items-center justify-between gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
    >
      {children}
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
    </Link>
  )
}

function CardTitle({ id }: { id: MessageKey }) {
  return (
    <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
      <FormattedMessage id={id} />
    </h2>
  )
}

/*
 * Past about this many characters a write-up starts folded: in full it is as
 * tall as a screen or more, and the grid row it sits in would leave a gap
 * under the cards beside it. Counted on the text, so no measuring is needed.
 */
const foldedFrom = 480

/** The rich editor's code, fetched when an organizer is about to open it and never before. */
const editorCode = onDemand(() =>
  import('./description-editor').then((module) => module.DescriptionEditor),
)
const DescriptionEditor = editorCode.Component

/**
 * What the organizers wrote about the day: the story of how it went, or what
 * to know before it. They write it here, in place, as it will look; it is
 * saved as Markdown when the text loses focus and when they are done, live
 * like every setting of the pelada (with undo), never per keystroke.
 */
export function AboutCard({ session, editable }: { session: Session; editable: boolean }) {
  const intl = useIntl()
  const bodyId = useId()
  const description = session.description
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  /* What was last sent, so a blur and "done" right after it do not send it twice. */
  const [sent, setSent] = useState<string>()
  const trimmed = draft.trim()
  const tooLong = trimmed.length > maxMarkdownLength

  function save(): void {
    if (tooLong || trimmed === (sent ?? description ?? '')) return
    setSent(trimmed)
    if (trimmed === '') {
      void setSessionDescription({ sessionId: session.id, description: null })
      return
    }
    const parsed = Markdown.safeParse(trimmed)
    if (parsed.success) {
      void setSessionDescription({ sessionId: session.id, description: parsed.data })
    }
  }

  function startEditing(): void {
    setDraft(description ?? '')
    setSent(undefined)
    setEditing(true)
  }

  const title = intl.formatMessage({ id: 'session.about.title' })
  const header = (
    <div className="flex min-h-11 items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <CardTitle id="session.about.title" />
        {/* What the card is for is an explanation for those who write it, not something to read every time. */}
        {editable ? (
          <FieldHelp label={title} help={intl.formatMessage({ id: 'session.about.empty' })} />
        ) : null}
      </div>
      {editable && !editing && description !== undefined ? (
        <IconButton
          label={intl.formatMessage({ id: 'session.about.edit' })}
          data-testid="session-about-edit"
          className="-my-2"
          onPointerEnter={editorCode.preload}
          onFocus={editorCode.preload}
          onClick={startEditing}
        >
          <Pencil aria-hidden="true" className="size-5" />
        </IconButton>
      ) : null}
    </div>
  )

  if (editing) {
    const left = maxMarkdownLength - trimmed.length
    return (
      /* Wider while written in, where the grid has the room. */
      <Card className="flex flex-col gap-3 @3xl/hub:col-span-2" data-testid="session-about">
        {header}
        <Suspense fallback={<div className="min-h-52 rounded-xl border border-border" />}>
          <DescriptionEditor
            initial={description ?? ''}
            label={title}
            onChange={setDraft}
            onBlur={save}
          />
        </Suspense>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {tooLong ? (
            <p className="mr-auto text-sm text-danger" role="alert">
              <FormattedMessage id="session.about.tooLong" values={{ max: maxMarkdownLength }} />
            </p>
          ) : left <= maxMarkdownLength / 10 ? (
            <p className="mr-auto text-sm text-text-muted tabular-nums" aria-live="polite">
              <FormattedMessage id="markdown.left" values={{ count: left }} />
            </p>
          ) : null}
          <Button
            size="sm"
            disabled={tooLong}
            data-testid="session-about-done"
            onClick={() => {
              save()
              setEditing(false)
            }}
          >
            <FormattedMessage id="session.about.done" />
          </Button>
        </div>
      </Card>
    )
  }

  if (description === undefined) {
    return (
      <Card className="flex flex-col gap-3" data-testid="session-about">
        {header}
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          data-testid="session-about-write"
          onPointerEnter={editorCode.preload}
          onFocus={editorCode.preload}
          onClick={startEditing}
        >
          <Pencil aria-hidden="true" className="size-4" />
          <FormattedMessage id="session.about.write" />
        </Button>
      </Card>
    )
  }

  const foldable = plainTextOf(description).length > foldedFrom
  const folded = foldable && !open
  return (
    <Card className="flex flex-col gap-3" data-testid="session-about">
      {header}
      <MarkdownText
        id={bodyId}
        source={description}
        className={cn('max-w-prose', folded && 'max-h-80 overflow-hidden mask-b-from-60%')}
      />
      {foldable ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          data-testid="session-about-toggle"
          className="-mx-2 -mb-2 flex min-h-11 items-center justify-between gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          onClick={() => {
            setOpen(!open)
          }}
        >
          <FormattedMessage id={open ? 'session.about.less' : 'session.about.more'} />
          <ChevronDown
            aria-hidden="true"
            className={cn('size-5 shrink-0 text-text-muted', open && 'rotate-180')}
          />
        </button>
      ) : null}
    </Card>
  )
}

/**
 * The match rolling now, then the most recent, each with the number it has in
 * the day. A day of one match shows it large, as the game of the day, with no
 * way on to a list that holds nothing more.
 */
export function LatestMatchesCard({
  sessionId,
  play,
  pages,
}: {
  sessionId: SessionId
  play: SessionPlay
  pages: TeamPages
}) {
  const latest = useMemo(() => pickableMatches(play.matches).slice(0, shownMatches), [play.matches])
  if (latest.length === 0) return null
  const only = play.matches.length === 1
  return (
    <Card className="flex flex-col gap-1" data-testid="latest-matches">
      <CardTitle id={only ? 'session.latest.only' : 'session.latest.title'} />
      <ol>
        {latest.map(({ match, number }) => (
          <li key={match.id} className="flex border-b border-border last:border-b-0">
            <MatchRow
              match={match}
              number={number}
              events={play.eventsByMatch.get(match.id) ?? []}
              open={{ sessionId, testId: `latest-match-${String(number)}` }}
              pages={pages}
              featured={only}
            />
          </li>
        ))}
      </ol>
      {only ? null : (
        <AreaLink area="matches" sessionId={sessionId}>
          <FormattedMessage id="session.latest.all" values={{ count: play.matches.length }} />
        </AreaLink>
      )}
    </Card>
  )
}

/**
 * The pelada's money at a glance, under the caixa's own rules: the numbers
 * count only what this person may see, and who still owes is for who sees
 * everyone. Base register only.
 */
export function LedgerCard({
  session,
  money,
}: {
  session: Session
  /** The viewer manages the caixa: an empty one offers to record the first expense. */
  money: boolean
}) {
  const intl = useIntl()
  const [spending, setSpending] = useState(false)
  const format = useFormat()
  const viewer = useViewer().playerId
  const group = useGroup(session.groupId)
  const ledger = useLedger(session.groupId)
  const { standing } = useStanding(session.groupId, viewer)
  const access = ledgerAccess(standing, group?.ledger ?? defaultLedgerSettings)
  const timeZone = intl.timeZone ?? 'America/Sao_Paulo'
  const inView = useMemo(() => {
    const filters: Filters = { ...noFilters, scope: { kind: 'session', id: session.id } }
    return entriesIn(ledger, filters, (instant) => calendarDay(Date.parse(instant), timeZone))
  }, [ledger, session.id, timeZone])
  const paid = useMemo(() => paidCharges(ledger), [ledger])
  /* The marked price until the day's court expense stands: it is recorded when the day is finished. */
  const planned = useMemo(
    () =>
      session.status !== 'cancelled' &&
      session.courtCost > 0 &&
      !effectiveEntries(ledger).some(
        (entry) =>
          entry.kind === 'expense' && entry.category === 'court' && entry.sessionId === session.id,
      ),
    [ledger, session.id, session.status, session.courtCost],
  )

  if (access.sees === 'none') return null
  const seen = inView.filter(visibleTo(viewer, access))
  const totals = viewTotals(seen, balancesOf(inView), paid)
  const seesBalances = access.sees === 'everything'

  return (
    <Card className="flex flex-col gap-3" data-testid="overview-ledger-card">
      <CardTitle id="embedded.ledger" />
      {planned && access.sees !== 'own' ? (
        <p className="text-sm text-text-muted" data-testid="overview-planned-court">
          <FormattedMessage
            id={session.status === 'finished' ? 'ledger.planned.cardLate' : 'ledger.planned.card'}
            values={{ amount: format.money(session.courtCost) }}
          />
        </p>
      ) : null}
      {seen.length === 0 ? (
        <>
          {planned ? null : (
            <p className="text-sm text-text-muted">
              <FormattedMessage id="embedded.ledger.empty" />
            </p>
          )}
          {money && session.status !== 'cancelled' ? (
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              aria-haspopup="dialog"
              data-testid="overview-ledger-expense"
              onClick={() => {
                setSpending(true)
              }}
            >
              <Receipt aria-hidden="true" className="size-4 shrink-0" />
              <FormattedMessage id="session.quick.expense" />
            </Button>
          ) : null}
        </>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Tile
            label={intl.formatMessage({ id: 'embedded.ledger.spent' })}
            value={format.money(totals.spent)}
          />
          {totals.sharers === 0 ? null : (
            <Tile
              label={intl.formatMessage({ id: 'embedded.ledger.perHead' })}
              value={format.money(Math.round(totals.shared / totals.sharers))}
              hint={intl.formatMessage(
                { id: 'embedded.ledger.perHead.detail' },
                { count: totals.sharers },
              )}
            />
          )}
          {seesBalances ? (
            <Tile
              label={intl.formatMessage({ id: 'embedded.ledger.pending' })}
              value={format.money(totals.pending)}
              tone={totals.pending > 0 ? 'warning' : 'positive'}
            />
          ) : null}
        </div>
      )}
      <AreaLink area="ledger" sessionId={session.id}>
        <FormattedMessage id="session.card.ledger" />
      </AreaLink>
      {spending ? (
        <QuickExpense
          session={session}
          onClose={() => {
            setSpending(false)
          }}
        />
      ) : null}
    </Card>
  )
}

/** A side of the next match as the strip names it. */
function stripSide(side: PreviewSide): StripSide {
  return side.kind === 'winner'
    ? { kind: 'winner' }
    : {
        kind: 'team',
        team: side.sheet,
        have: squadOf(side.sheet.lineup).length,
        size: side.sheet.lineup.slots.length,
      }
}

/**
 * "Agora / Próxima / De fora" while the day is played, read-only: the same
 * strip Times opens the panel from, for everyone who sees the day. Mount it
 * only on a live day with a match: the stored plan outlives a finished day.
 */
export function DayStripCard({ day }: { day: SessionDay }) {
  const matchUp = useLiveMatchUp(day)
  const [step, setStep] = useState(false)
  const { play, squad, bonds } = day
  const live = play.matches.find((match) => match.status === 'live')
  const events = live ? (play.eventsByMatch.get(live.id) ?? []) : []
  const home = live && sideStart(live, events, 'home')
  const away = live && sideStart(live, events, 'away')
  const now = live && home && away ? { home, away, result: matchResultOf(live, events) } : undefined
  const sameTeams =
    matchUp.selected?.choice.kind === 'plan' && matchUp.selected.choice.plan.kind === 'rematch'
  const next = {
    home: stripSide(matchUp.shown.home),
    away: stripSide(matchUp.shown.away),
    sameTeams,
  }
  return (
    <div className="flex flex-col gap-1.5" data-testid="overview-day-strip">
      <DayStrip
        now={now}
        clock={
          live?.startedAt === undefined ? undefined : (
            <StripClock match={live} events={events} length={day.session.matchMinutes} />
          )
        }
        next={next}
        line={matchUp.line}
        squad={squad}
        onOpen={() => {
          setStep(true)
        }}
      />
      {/* The same step the pitch opens; whoever may not run the board only reads it. */}
      <NextStep
        open={step}
        onOpenChange={setStep}
        matchUp={matchUp}
        squad={squad}
        bonds={bonds}
        readOnly={!day.can('board.operate')}
      />
    </div>
  )
}
