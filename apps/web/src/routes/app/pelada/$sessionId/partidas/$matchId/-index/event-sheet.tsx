import {
  MatchMinute,
  minuteAt,
  sideNow,
  squadOf,
  type GoalEvent,
  type Match,
  type MatchEvent,
  type PlayerId,
  type Side,
} from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { amendGoal, now, recordCard, recordGoal } from '@/lib/data'
import { nameOf, type Squad } from '../../../../../-shared/use-squad'

export type EventDraft = { type: 'goal'; editing?: GoalEvent } | { type: 'card' }

/** Add a goal or a card, or edit a goal. Only the team is required for a goal. */
export function EventSheet({
  draft,
  match,
  events,
  squad,
  onClose,
}: {
  draft: EventDraft | undefined
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  onClose: () => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      open={draft !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={
        draft?.type === 'card'
          ? intl.formatMessage({ id: 'event.card' })
          : intl.formatMessage({ id: 'event.goal' })
      }
      description={intl.formatMessage({ id: 'event.optional' })}
    >
      {draft ? (
        <Form draft={draft} match={match} events={events} squad={squad} onClose={onClose} />
      ) : null}
    </Sheet>
  )
}

function Form({
  draft,
  match,
  events,
  squad,
  onClose,
}: {
  draft: EventDraft
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  onClose: () => void
}) {
  const intl = useIntl()
  const editing = draft.type === 'goal' ? draft.editing : undefined
  const [side, setSide] = useState<Side>(editing?.teamId === match.awayTeamId ? 'away' : 'home')
  const [playerId, setPlayerId] = useState<PlayerId | undefined>(editing?.scorerId)
  const [assistId, setAssistId] = useState<PlayerId | undefined>(editing?.assistId)
  const [card, setCard] = useState<'yellow' | 'red'>('yellow')
  const [note, setNote] = useState(editing?.note ?? '')
  const [minute, setMinute] = useState(() => {
    if (editing) return editing.minute?.toString() ?? ''
    /* A running match knows the minute; a finished one never guesses. */
    return match.status === 'live' && match.startedAt !== undefined
      ? minuteAt(match.startedAt, now()).toString()
      : ''
  })
  const [showError, setShowError] = useState(false)

  const home = sideNow(match, events, 'home')
  const away = sideNow(match, events, 'away')
  if (!home || !away) return null
  const team = side === 'home' ? home : away
  const members = squadOf(team.lineup)
  const listed = members.length > 0 ? members : squad.poolIds
  /* Keep whoever is already named, even if they are not in the list any more. */
  const people = [
    ...new Set([...listed, ...(playerId ? [playerId] : []), ...(assistId ? [assistId] : [])]),
  ]

  const typed = minute === '' ? null : MatchMinute.safeParse(Number(minute))
  const minuteWrong = typed !== null && !typed.success
  const missingPlayer = draft.type === 'card' && playerId === undefined

  function save(): void {
    if (minuteWrong || missingPlayer) {
      setShowError(true)
      return
    }
    const value = typed?.success ? typed.data : null
    const text = note.trim()
    if (draft.type === 'card') {
      if (playerId === undefined) return
      void recordCard({ matchId: match.id, teamId: team.id, playerId, card, minute: value })
    } else if (editing) {
      void amendGoal({
        eventId: editing.id,
        teamId: team.id,
        scorerId: playerId ?? null,
        assistId: assistId ?? null,
        minute: value,
        note: text === '' ? null : text,
      })
    } else {
      void recordGoal({
        matchId: match.id,
        teamId: team.id,
        minute: value,
        ...(playerId === undefined ? {} : { scorerId: playerId }),
        ...(assistId === undefined ? {} : { assistId }),
        ...(text === '' ? {} : { note: text }),
      })
    }
    onClose()
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
    >
      <Segmented
        label={intl.formatMessage({ id: 'play.card.team' })}
        value={side}
        onValueChange={(next) => {
          setSide(next)
          setPlayerId(undefined)
          setAssistId(undefined)
        }}
        options={[
          { value: 'home', label: home.name },
          { value: 'away', label: away.name },
        ]}
      />
      {draft.type === 'card' ? (
        <Segmented
          label={intl.formatMessage({ id: 'play.card.colour' })}
          value={card}
          onValueChange={setCard}
          options={[
            { value: 'yellow', label: intl.formatMessage({ id: 'play.card.yellow' }) },
            { value: 'red', label: intl.formatMessage({ id: 'play.card.red' }) },
          ]}
        />
      ) : null}
      <Combobox
        label={intl.formatMessage({
          id: draft.type === 'card' ? 'event.player' : 'event.scorer',
        })}
        value={playerId ?? ''}
        data-testid="event-player"
        options={[
          { value: '', label: intl.formatMessage({ id: 'event.nobody' }) },
          ...people.map((id) => ({ value: id, label: nameOf(squad, id) })),
        ]}
        onValueChange={(value) => {
          const chosen = people.find((id) => id === value)
          setPlayerId(chosen)
          if (chosen !== undefined && chosen === assistId) setAssistId(undefined)
        }}
        {...(showError && missingPlayer
          ? { error: intl.formatMessage({ id: 'event.player.error' }) }
          : {})}
      />
      {draft.type === 'goal' ? (
        <Combobox
          label={intl.formatMessage({ id: 'event.assist' })}
          value={assistId ?? ''}
          data-testid="event-assist"
          options={[
            { value: '', label: intl.formatMessage({ id: 'event.nobody' }) },
            ...people
              .filter((id) => id !== playerId)
              .map((id) => ({ value: id, label: nameOf(squad, id) })),
          ]}
          onValueChange={(value) => {
            setAssistId(people.find((id) => id === value))
          }}
        />
      ) : null}
      <TextField
        label={intl.formatMessage({ id: 'event.minute' })}
        hint={intl.formatMessage({ id: 'event.minute.hint' })}
        inputMode="numeric"
        value={minute}
        data-testid="event-minute"
        onChange={(event) => {
          setMinute(event.target.value)
        }}
        {...(showError && minuteWrong
          ? { error: intl.formatMessage({ id: 'event.minute.error' }) }
          : {})}
      />
      {draft.type === 'goal' ? (
        <TextField
          label={intl.formatMessage({ id: 'event.note' })}
          placeholder={intl.formatMessage({ id: 'event.note.placeholder' })}
          maxLength={140}
          value={note}
          data-testid="event-note"
          onChange={(event) => {
            setNote(event.target.value)
          }}
        />
      ) : null}
      <Button type="submit" fullWidth data-testid="event-save">
        <FormattedMessage id="event.save" />
      </Button>
    </form>
  )
}
