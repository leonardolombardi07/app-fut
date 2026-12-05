import { momentKinds, type Match, type MatchEvent } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { SubstitutionSheet } from './substitution-sheet'
import { type Squad } from '../use-squad'
import { LookIcon, lookLabel, type Look } from './event-look'
import { type AttachMedia } from '../media/line-media'
import { EventSheet, type EventDraft, type FormStart, type MatchLength } from './event-sheet'

/** What is being logged: still choosing, a substitution, or a line in its form. */
export type LogDraft =
  { step: 'pick' } | { step: 'substitution' } | { step: 'form'; draft: EventDraft }

type Choice = {
  look: Look
  start: FormStart | 'substitution'
  testId: string
  /** Words of its own, when the look alone would say too little. */
  named?: 'event.pick.otherCard'
}

/* The common lines first, each one tap: goals, then cards, then substitutions. */
const common: readonly Choice[] = [
  { look: { type: 'goal', penalty: false }, start: { type: 'goal' }, testId: 'pick-goal' },
  {
    look: { type: 'card', card: 'yellow' },
    start: { type: 'card', card: 'yellow' },
    testId: 'pick-yellow',
  },
  { look: { type: 'card', card: 'red' }, start: { type: 'card', card: 'red' }, testId: 'pick-red' },
  { look: { type: 'substitution', way: 'both' }, start: 'substitution', testId: 'pick-sub' },
]

/* The rarer lines, one step deeper. */
const rarer: readonly Choice[] = [
  { look: { type: 'ownGoal' }, start: { type: 'ownGoal' }, testId: 'pick-own-goal' },
  /* Stands for every colour a group adds: its form offers them all. */
  {
    look: { type: 'card', card: 'blue' },
    start: { type: 'card', card: 'blue' },
    testId: 'pick-card',
    named: 'event.pick.otherCard',
  },
  ...momentKinds.map((kind) => ({
    look: { type: 'moment', kind } as const,
    start: { type: 'moment', kind } as const,
    testId: `pick-${kind}`,
  })),
]

/**
 * Everything needed to log a line of one match, from any screen: the choice of
 * what happened, its form, and the substitution sheet.
 */
export function LogEvent({
  draft,
  onDraftChange,
  match,
  events,
  squad,
  session,
  subject,
  onAttach,
}: {
  draft: LogDraft | undefined
  onDraftChange: (draft: LogDraft | undefined) => void
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  /** How long its matches are meant to last: the pelada's or the championship's. */
  session: MatchLength
  /** Which match, when the screen does not already say it: "Partida 2". */
  subject?: string
  /** Offers photos and videos with a line, for whoever may add them. */
  onAttach?: AttachMedia | undefined
}) {
  const intl = useIntl()
  function choose(choice: Choice): void {
    onDraftChange(
      choice.start === 'substitution'
        ? { step: 'substitution' }
        : { step: 'form', draft: { start: choice.start } },
    )
  }
  function close(): void {
    onDraftChange(undefined)
  }
  return (
    <>
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={draft?.step === 'pick'}
        onOpenChange={(open) => {
          if (!open) close()
        }}
        title={intl.formatMessage({ id: 'event.pick.title' })}
        {...(subject === undefined ? {} : { description: subject })}
      >
        <div className="flex flex-col gap-4" data-testid="event-pick">
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {common.map((choice) => (
              <li key={choice.testId}>
                <ChoiceButton choice={choice} size="large" onChoose={choose} />
              </li>
            ))}
          </ul>
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-text-muted uppercase">
              {intl.formatMessage({ id: 'event.pick.more' })}
            </h3>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {rarer.map((choice) => (
                <li key={choice.testId}>
                  <ChoiceButton choice={choice} size="small" onChoose={choose} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      </Sheet>
      <EventSheet
        draft={draft?.step === 'form' ? draft.draft : undefined}
        match={match}
        events={events}
        squad={squad}
        session={session}
        onAttach={onAttach}
        onClose={close}
      />
      <SubstitutionSheet
        open={draft?.step === 'substitution'}
        onOpenChange={(open) => {
          if (!open) close()
        }}
        match={match}
        events={events}
        squad={squad}
      />
    </>
  )
}

function ChoiceButton({
  choice,
  size,
  onChoose,
}: {
  choice: Choice
  size: 'large' | 'small'
  onChoose: (choice: Choice) => void
}) {
  const intl = useIntl()
  const label =
    choice.named === undefined
      ? lookLabel(intl, choice.look)
      : intl.formatMessage({ id: choice.named })
  return (
    <button
      type="button"
      data-testid={choice.testId}
      onClick={() => {
        onChoose(choice)
      }}
      className={
        size === 'large'
          ? 'flex min-h-20 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-border p-3 text-center font-semibold hover:bg-surface-muted'
          : 'flex min-h-12 w-full items-center gap-2 rounded-xl border border-border px-3 text-left text-sm font-semibold hover:bg-surface-muted'
      }
    >
      <LookIcon look={choice.look} />
      <span className="min-w-0 break-words">{label}</span>
    </button>
  )
}
