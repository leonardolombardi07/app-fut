import {
  MatchMinute,
  PlayerId,
  cardColours,
  extraTimeOf,
  initials,
  maxMarkdownLength,
  maxMomentPlayers,
  minuteAt,
  momentIsEmpty,
  momentKinds,
  phaseOf,
  sideNow,
  startersOf,
  type CardColour,
  type Instant,
  type Match,
  type MatchEventId,
  type MatchEvent,
  type MomentKind,
  type PlayContent,
  type Session,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import { ImagePlus, Plus, X } from 'lucide-react'
import { useRef, useState, type ReactNode, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { CardMark } from '@/components/ui/card-mark'
import { Combobox, ComboboxMenu, type ComboboxOption } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import { TeamBadge } from '@/components/ui/team-badge'
import { MarkdownEditor } from '@/components/ui/markdown-editor'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import {
  amendEvent,
  descriptionOf,
  type EditableEvent,
  mediaAccept,
  now,
  recordCard,
  recordGoal,
  recordMoment,
  recordOwnGoal,
  teamPicture,
  useNow,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { type AttachMedia } from '../media/line-media'
import { PlayerAvatar } from '../player-avatar'
import { nameOf, type Squad } from '../use-squad'
import { LookIcon, lookLabel } from './event-look'
import { useTeamName } from '@/lib/team-label'

/**
 * Someone of the pelada, with their photo when they have one. Zoomable unless
 * it sits inside a control, such as a combobox option.
 */
function SquadAvatar({
  squad,
  id,
  zoomable = true,
}: {
  squad: Squad
  id: PlayerId
  zoomable?: boolean
}) {
  const person = squad.byId.get(id)
  return person === undefined ? (
    <Avatar initials={initials(nameOf(squad, id))} size="sm" />
  ) : (
    <PlayerAvatar player={person.player} size="sm" zoomable={zoomable} />
  )
}

/** Where a new line starts: its kind, and what the button that opened it already said. */
export type FormStart =
  | { type: 'goal'; side?: Side }
  | { type: 'ownGoal' }
  | { type: 'card'; card?: CardColour }
  | { type: 'moment'; kind: MomentKind }

export type EventDraft = { start: FormStart; editing?: EditableEvent }

/** What the form needs of the pelada or championship: how long its matches are meant to last. */
export type MatchLength = Pick<Session, 'matchMinutes'>

/** The start that matches a line being edited. */
export function startOf(event: EditableEvent): FormStart {
  switch (event.type) {
    case 'goal':
      return { type: 'goal' }
    case 'ownGoal':
      return { type: 'ownGoal' }
    case 'card':
      return { type: 'card', card: event.card }
    case 'moment':
      return { type: 'moment', kind: event.kind }
  }
}

/** A match with no length known is drawn on an hour: room for any pelada game. */
const fallbackLength = 60

/**
 * The minutes a slider offers: from the start to the end of the match, by its
 * clock when it ran one, else by the session's match length. A minute already
 * logged or reached by a live clock always fits.
 */
export function minuteRange(
  match: Match,
  session: MatchLength,
  known: number | null,
  at: Instant,
): number {
  const ran =
    match.startedAt !== undefined && match.endedAt !== undefined
      ? Math.ceil((Date.parse(match.endedAt) - Date.parse(match.startedAt)) / 60_000)
      : undefined
  const live =
    match.status === 'live' && match.startedAt !== undefined ? minuteAt(match.startedAt, at) : 0
  const length = ran ?? session.matchMinutes ?? fallbackLength
  return Math.min(240, Math.max(1, length, live, known ?? 0))
}

/** Log or edit one line of the match: a goal, an own goal, a card, a moment. */
export function EventSheet({
  draft,
  match,
  events,
  squad,
  session,
  poolLabel,
  onAttach,
  onClose,
}: {
  draft: EventDraft | undefined
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  session: MatchLength
  /** What the people of a side with no lineup are, over their list: by default, who came to the pelada. */
  poolLabel?: string | undefined
  /** Offers photos and videos with the line, for whoever may add them. */
  onAttach?: AttachMedia | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={draft !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={
        draft?.editing === undefined
          ? lookLabel(intl, lookOfStart(draft?.start ?? { type: 'goal' }))
          : intl.formatMessage({ id: 'event.edit.title' })
      }
      description={intl.formatMessage({ id: 'event.optional' })}
    >
      {draft ? (
        <Form
          draft={draft}
          match={match}
          events={events}
          squad={squad}
          session={session}
          poolLabel={poolLabel}
          onAttach={onAttach}
          onClose={onClose}
        />
      ) : null}
    </Sheet>
  )
}

function lookOfStart(start: FormStart) {
  switch (start.type) {
    case 'goal':
      return { type: 'goal', penalty: false } as const
    case 'ownGoal':
      return { type: 'ownGoal' } as const
    case 'card':
      return { type: 'card', card: start.card ?? 'yellow' } as const
    case 'moment':
      return { type: 'moment', kind: start.kind } as const
  }
}

type Kind = PlayContent['type']
/** `none`: a moment about the game, on no side. */
type SideChoice = Side | 'none'

function other(side: Side): Side {
  return side === 'home' ? 'away' : 'home'
}

type FormState = {
  kind: Kind
  side: SideChoice
  playerId: PlayerId | undefined
  assistId: PlayerId | undefined
  others: PlayerId[]
  penalty: boolean
  /** Scored in extra time: offered only while the match has extra time. */
  extraTime: boolean
  card: CardColour
  momentKind: MomentKind
  minute: number | null
  description: string
}

/** The form's starting values, from the line being edited or from the button that opened it. */
function initialState(draft: EventDraft, match: Match, events: readonly MatchEvent[]): FormState {
  const { editing, start } = draft
  function sideOf(teamId: string | undefined): SideChoice {
    if (teamId === undefined) return 'none'
    return teamId === match.awayTeamId ? 'away' : 'home'
  }
  /* A running match knows the minute; a finished one never guesses. */
  const clock =
    match.status === 'live' && match.startedAt !== undefined
      ? minuteAt(match.startedAt, now(), events)
      : null
  const base: FormState = {
    kind: start.type,
    side: 'home',
    playerId: undefined,
    assistId: undefined,
    others: [],
    penalty: false,
    /* A new goal of a match in extra time was scored in it, as the board's tap says. */
    extraTime: editing === undefined && phaseOf(match, events) === 'extraTime',
    card: start.type === 'card' ? (start.card ?? 'yellow') : 'yellow',
    momentKind: start.type === 'moment' ? start.kind : 'highlight',
    minute: editing === undefined ? clock : (editing.minute ?? null),
    description: editing?.description ?? '',
  }
  if (editing === undefined) {
    const side: SideChoice =
      start.type === 'goal' ? (start.side ?? 'home') : start.type === 'moment' ? 'none' : 'home'
    return { ...base, side }
  }
  switch (editing.type) {
    case 'goal':
      return {
        ...base,
        side: sideOf(editing.teamId),
        playerId: editing.scorerId,
        assistId: editing.assistId,
        penalty: editing.penalty === true,
        extraTime: editing.extraTime === true,
      }
    case 'ownGoal': {
      /* The form asks which side the goal counted for. */
      const own = sideOf(editing.teamId)
      return {
        ...base,
        side: own === 'none' ? own : other(own),
        playerId: editing.playerId,
        extraTime: editing.extraTime === true,
      }
    }
    case 'card':
      return { ...base, side: sideOf(editing.teamId), playerId: editing.playerId }
    case 'moment':
      return {
        ...base,
        side: sideOf(editing.teamId),
        playerId: editing.players[0],
        others: editing.players.slice(1),
      }
  }
}

function Form({
  draft,
  match,
  events,
  squad,
  session,
  poolLabel,
  onAttach,
  onClose,
}: {
  draft: EventDraft
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  session: MatchLength
  poolLabel: string | undefined
  onAttach: AttachMedia | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const at = useNow()
  const formId = useId()
  const [initial] = useState(() => initialState(draft, match, events))
  const [kind, setKind] = useState<Kind>(initial.kind)
  const [side, setSide] = useState<SideChoice>(initial.side)
  const [playerId, setPlayerId] = useState(initial.playerId)
  const [assistId, setAssistId] = useState(initial.assistId)
  const [others, setOthers] = useState(initial.others)
  const [penalty, setPenalty] = useState(initial.penalty)
  const [extraTime, setExtraTime] = useState(initial.extraTime)
  /* The switch is there only while extra time stands; without it the flag means nothing. */
  const hasExtraTime = extraTimeOf(events) !== undefined
  const inExtra = hasExtraTime && extraTime
  const [card, setCard] = useState(initial.card)
  const [momentKind, setMomentKind] = useState(initial.momentKind)
  const [minute, setMinute] = useState<number | null>(initial.minute)
  const [description, setDescription] = useState(initial.description)
  const [writing, setWriting] = useState(kind === 'moment' || initial.description !== '')
  const [showError, setShowError] = useState(false)
  const [files, setFiles] = useState<readonly File[]>([])

  const home = sideNow(match, events, 'home')
  const away = sideNow(match, events, 'away')
  if (!home || !away) return null
  const teams: Record<Side, TeamSheet> = { home, away }
  const max = minuteRange(match, session, initial.minute, at)

  function option(id: PlayerId, group: string): ComboboxOption<string> {
    return {
      value: id,
      label: nameOf(squad, id),
      group,
      media: <SquadAvatar squad={squad} id={id} zoomable={false} />,
    }
  }
  /*
   * Who to suggest for one side: on the pitch first, then the bench. With no
   * lineup logged it could have been anyone at the pelada.
   */
  function candidates(of: Side): ComboboxOption<string>[] {
    const team = teams[of]
    const onPitch = startersOf(team.lineup)
    const bench = team.lineup.bench
    if (onPitch.length + bench.length === 0) {
      return squad.poolIds.map((id) =>
        option(id, poolLabel ?? intl.formatMessage({ id: 'event.group.present' })),
      )
    }
    return [
      ...onPitch.map((id) =>
        option(id, intl.formatMessage({ id: 'event.group.onPitch' }, { team: teamName(team) })),
      ),
      ...bench.map((id) =>
        option(id, intl.formatMessage({ id: 'event.group.bench' }, { team: teamName(team) })),
      ),
    ]
  }
  /** Both sides, the given one first, each person once. */
  function everyone(first: Side): ComboboxOption<string>[] {
    const seen = new Set<string>()
    return [...candidates(first), ...candidates(other(first))].filter((entry) => {
      if (seen.has(entry.value)) return false
      seen.add(entry.value)
      return true
    })
  }
  /** Keep whoever is already named, even if the list no longer has them. */
  function keeping(list: ComboboxOption<string>[], ids: readonly (PlayerId | undefined)[]) {
    const listed = new Set(list.map((entry) => entry.value))
    const extra = ids.flatMap((id) =>
      id === undefined || listed.has(id)
        ? []
        : [option(id, intl.formatMessage({ id: 'event.group.named' }))],
    )
    return [...list, ...extra]
  }
  function without(list: ComboboxOption<string>[], ids: readonly (PlayerId | undefined)[]) {
    return list.filter((entry) => !ids.some((id) => id === entry.value))
  }
  function pick(list: ComboboxOption<string>[], value: string): PlayerId | undefined {
    return list.some((entry) => entry.value === value) ? PlayerId.parse(value) : undefined
  }

  /* The side whose players are asked for: for an own goal, the side it did not count for. */
  const playerSide: Side | undefined =
    side === 'none' ? undefined : kind === 'ownGoal' ? other(side) : side
  const mainList = keeping(
    playerSide === undefined
      ? everyone('home')
      : kind === 'moment'
        ? everyone(playerSide)
        : candidates(playerSide),
    [playerId],
  )
  const assistList = keeping(
    without(playerSide === undefined ? [] : candidates(playerSide), [playerId]),
    [assistId],
  )
  const othersList = without(
    playerSide === undefined ? everyone('home') : everyone(other(playerSide)),
    [playerId, ...others],
  )

  const missingPlayer = kind === 'card' && playerId === undefined
  const typed = descriptionOf(description)
  const emptyMoment =
    kind === 'moment' &&
    momentIsEmpty({
      players: playerId === undefined ? others : [playerId, ...others],
      ...typed,
    })

  function contentNow(): PlayContent | undefined {
    const when = minute === null ? {} : { minute: MatchMinute.parse(minute) }
    switch (kind) {
      case 'goal':
        if (side === 'none') return undefined
        return {
          type: 'goal',
          teamId: teams[side].id,
          ...(playerId === undefined ? {} : { scorerId: playerId }),
          ...(assistId === undefined ? {} : { assistId }),
          ...(penalty ? { penalty: true as const } : {}),
          ...(inExtra ? { extraTime: true as const } : {}),
          ...when,
          ...typed,
        }
      case 'ownGoal':
        if (side === 'none') return undefined
        return {
          type: 'ownGoal',
          teamId: teams[other(side)].id,
          ...(playerId === undefined ? {} : { playerId }),
          ...(inExtra ? { extraTime: true as const } : {}),
          ...when,
          ...typed,
        }
      case 'card':
        if (side === 'none' || playerId === undefined) return undefined
        return { type: 'card', teamId: teams[side].id, playerId, card, ...when, ...typed }
      case 'moment':
        return {
          type: 'moment',
          kind: momentKind,
          players: playerId === undefined ? others : [playerId, ...others],
          ...(side === 'none' ? {} : { teamId: teams[side].id }),
          ...when,
          ...typed,
        }
    }
  }

  function save(): void {
    const content = contentNow()
    if (missingPlayer || emptyMoment || content === undefined) {
      setShowError(true)
      return
    }
    const { editing } = draft
    if (editing) {
      attach(amendEvent({ eventId: editing.id, content }))
      onClose()
      return
    }
    const minuteGiven = content.minute ?? null
    const text = typed.description
    switch (content.type) {
      case 'goal':
        attach(
          recordGoal({
            matchId: match.id,
            teamId: content.teamId,
            minute: minuteGiven,
            ...(content.scorerId === undefined ? {} : { scorerId: content.scorerId }),
            ...(content.assistId === undefined ? {} : { assistId: content.assistId }),
            ...(content.penalty ? { penalty: true } : {}),
            extraTime: inExtra,
            ...(text === undefined ? {} : { description: text }),
          }),
        )
        break
      case 'ownGoal':
        attach(
          recordOwnGoal({
            matchId: match.id,
            teamId: content.teamId,
            minute: minuteGiven,
            ...(content.playerId === undefined ? {} : { playerId: content.playerId }),
            extraTime: inExtra,
            ...(text === undefined ? {} : { description: text }),
          }),
        )
        break
      case 'card':
        attach(
          recordCard({
            matchId: match.id,
            teamId: content.teamId,
            playerId: content.playerId,
            card: content.card,
            minute: minuteGiven,
            ...(text === undefined ? {} : { description: text }),
          }),
        )
        break
      case 'moment':
        attach(
          recordMoment({
            matchId: match.id,
            kind: content.kind,
            players: content.players,
            minute: minuteGiven,
            ...(content.teamId === undefined ? {} : { teamId: content.teamId }),
            ...(text === undefined ? {} : { description: text }),
          }),
        )
        break
    }
    onClose()
  }

  /* The media go up once the line is on screen with its id: a medium points at its line, never the reverse. */
  function attach(saved: Promise<MatchEventId | undefined>): void {
    if (onAttach === undefined || files.length === 0) {
      void saved
      return
    }
    const picked = files
    void saved.then((eventId) => {
      if (eventId !== undefined) onAttach({ files: picked, matchId: match.id, eventId })
    })
  }

  const playerLabel = intl.formatMessage({
    id:
      kind === 'goal'
        ? 'event.scorer'
        : kind === 'ownGoal'
          ? 'event.ownGoal.player'
          : kind === 'card'
            ? 'event.player'
            : 'event.moment.player',
  })

  return (
    <form
      id={formId}
      className="flex flex-col gap-4"
      data-testid="event-form"
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
    >
      {kind === 'goal' || kind === 'ownGoal' ? (
        <Segmented
          label={intl.formatMessage({ id: 'event.goalKind' })}
          value={kind}
          onValueChange={(next) => {
            setKind(next)
            setPlayerId(undefined)
            setAssistId(undefined)
          }}
          options={[
            { value: 'goal', label: intl.formatMessage({ id: 'event.goal' }) },
            { value: 'ownGoal', label: intl.formatMessage({ id: 'event.ownGoal' }) },
          ]}
        />
      ) : null}

      {kind === 'moment' ? (
        <Combobox
          label={intl.formatMessage({ id: 'event.moment.what' })}
          value={momentKind}
          data-testid="event-moment-kind"
          options={momentKinds.map((value) => ({
            value,
            label: intl.formatMessage({ id: 'event.moment.kind' }, { kind: value }),
            icon: <LookIcon look={{ type: 'moment', kind: value }} size="sm" />,
          }))}
          onValueChange={setMomentKind}
        />
      ) : null}

      <TeamChoice
        label={intl.formatMessage({
          id:
            kind === 'goal' || kind === 'ownGoal'
              ? 'event.team.goalFor'
              : kind === 'card'
                ? 'event.team.card'
                : 'event.team.moment',
        })}
        teams={teams}
        value={side}
        withNone={kind === 'moment'}
        onValueChange={(next) => {
          setSide(next)
          setPlayerId(undefined)
          setAssistId(undefined)
        }}
      />

      {kind === 'card' ? <CardChoice value={card} onValueChange={setCard} /> : null}

      <Combobox
        label={playerLabel}
        required={kind === 'card'}
        value={playerId ?? (kind === 'card' ? undefined : '')}
        placeholder={intl.formatMessage({ id: 'event.player.placeholder' })}
        data-testid="event-player"
        options={[
          ...(kind === 'card'
            ? []
            : [{ value: '', label: intl.formatMessage({ id: 'event.nobody' }) }]),
          ...mainList,
        ]}
        onValueChange={(value) => {
          const chosen = pick(mainList, value)
          setPlayerId(chosen)
          /* Nobody passes to themselves or is named twice in a moment. */
          if (chosen !== undefined && chosen === assistId) setAssistId(undefined)
          if (chosen !== undefined) setOthers(others.filter((id) => id !== chosen))
        }}
        {...(showError && missingPlayer
          ? { error: intl.formatMessage({ id: 'event.player.error' }) }
          : {})}
      />

      {kind === 'goal' ? (
        <Combobox
          label={intl.formatMessage({ id: 'event.assist' })}
          value={assistId ?? ''}
          data-testid="event-assist"
          options={[
            { value: '', label: intl.formatMessage({ id: 'event.assist.none' }) },
            ...assistList,
          ]}
          onValueChange={(value) => {
            setAssistId(pick(assistList, value))
          }}
        />
      ) : null}

      {kind === 'moment' ? (
        <Others
          label={intl.formatMessage({ id: 'event.moment.others' }, { kind: momentKind })}
          ids={others}
          options={othersList}
          room={maxMomentPlayers - 1 - others.length}
          squad={squad}
          onChange={setOthers}
        />
      ) : null}

      {kind === 'goal' ? (
        <Switch
          label={intl.formatMessage({ id: 'event.penalty' })}
          checked={penalty}
          onCheckedChange={setPenalty}
        />
      ) : null}

      {hasExtraTime && (kind === 'goal' || kind === 'ownGoal') ? (
        <Switch
          label={intl.formatMessage({ id: 'event.extraTime' })}
          checked={extraTime}
          onCheckedChange={setExtraTime}
        />
      ) : null}

      <MinuteField value={minute} max={max} onChange={setMinute} />

      {writing ? (
        <MarkdownEditor
          label={intl.formatMessage({ id: 'event.description' })}
          value={description}
          onValueChange={setDescription}
          maxLength={maxMarkdownLength}
          placeholder={intl.formatMessage({ id: 'event.description.placeholder' })}
          testId="event-description"
          {...(showError && emptyMoment
            ? { error: intl.formatMessage({ id: 'event.moment.empty' }) }
            : {})}
        />
      ) : (
        <Button
          variant="ghost"
          className="self-start px-0"
          data-testid="event-describe"
          onClick={() => {
            setWriting(true)
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          <FormattedMessage id="event.description.add" />
        </Button>
      )}

      {onAttach === undefined ? null : <MediaField files={files} onChange={setFiles} />}

      <SheetFooter>
        <Button type="submit" form={formId} fullWidth data-testid="event-save">
          <FormattedMessage id="event.save" />
        </Button>
      </SheetFooter>
    </form>
  )
}

/** The two teams as their kits, so a side is never told by name alone. */
function TeamChoice({
  label,
  teams,
  value,
  withNone,
  onValueChange,
}: {
  label: string
  teams: Record<Side, TeamSheet>
  value: SideChoice
  withNone: boolean
  onValueChange: (value: SideChoice) => void
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const choices: { value: SideChoice; label: string; badge: ReactNode }[] = [
    ...(['home', 'away'] as const).map((side) => ({
      value: side,
      label: teamName(teams[side]),
      badge: (
        <TeamBadge
          colours={teams[side].colours}
          name={teamName(teams[side])}
          picture={teamPicture(teams[side])}
        />
      ),
    })),
    ...(withNone
      ? [
          {
            value: 'none' as const,
            label: intl.formatMessage({ id: 'event.team.none' }),
            badge: null,
          },
        ]
      : []),
  ]
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className={cn('grid gap-2', withNone ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2')}>
        {choices.map((choice) => (
          <label
            key={choice.value}
            data-testid={`event-side-${choice.value}`}
            className={cn(
              'flex min-h-12 min-w-0 cursor-pointer items-center gap-2 rounded-xl border px-3',
              'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action',
              choice.value === value
                ? 'border-action bg-surface-muted ring-2 ring-action'
                : 'border-border hover:bg-surface-muted',
            )}
          >
            <input
              type="radio"
              name={label}
              value={choice.value}
              checked={choice.value === value}
              onChange={() => {
                onValueChange(choice.value)
              }}
              className="sr-only"
            />
            {choice.badge}
            <span className="min-w-0 flex-1 truncate font-semibold">{choice.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Every card colour, painted: yellow and red first, a group's own colours after. */
function CardChoice({
  value,
  onValueChange,
}: {
  value: CardColour
  onValueChange: (value: CardColour) => void
}) {
  const intl = useIntl()
  const label = intl.formatMessage({ id: 'play.card.colour' })
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {cardColours.map((colour) => (
          <label
            key={colour}
            data-testid={`event-card-${colour}`}
            className={cn(
              'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold md:min-h-9',
              'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action',
              colour === value
                ? 'border-action bg-surface-muted ring-2 ring-action'
                : 'border-border hover:bg-surface-muted',
            )}
          >
            <input
              type="radio"
              name={label}
              value={colour}
              checked={colour === value}
              onChange={() => {
                onValueChange(colour)
              }}
              className="sr-only"
            />
            <CardMark colour={colour} />
            {intl.formatMessage({ id: 'card.colour' }, { card: colour })}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Who else took part in a moment: the shooter of a saved shot, whoever was fouled. */
function Others({
  label,
  ids,
  options,
  room,
  squad,
  onChange,
}: {
  label: string
  ids: readonly PlayerId[]
  options: ComboboxOption<string>[]
  room: number
  squad: Squad
  onChange: (ids: PlayerId[]) => void
}) {
  const intl = useIntl()
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {ids.length === 0 ? null : (
        <ul className="flex flex-wrap gap-2">
          {ids.map((id) => (
            <li
              key={id}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border pl-1"
            >
              <SquadAvatar squad={squad} id={id} />
              <span className="text-sm font-semibold">{nameOf(squad, id)}</span>
              <IconButton
                label={intl.formatMessage(
                  { id: 'event.moment.remove' },
                  { name: nameOf(squad, id) },
                )}
                onClick={() => {
                  onChange(ids.filter((other) => other !== id))
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {room > 0 ? (
        <ComboboxMenu
          label={label}
          options={options}
          value={undefined}
          testId="event-others"
          onValueChange={(value) => {
            const chosen = options.find((entry) => entry.value === value)
            if (chosen) onChange([...ids, PlayerId.parse(chosen.value)])
          }}
          trigger={
            <Button variant="secondary" size="sm" className="min-h-11 self-start md:min-h-9">
              <Plus aria-hidden="true" className="size-4" />
              <FormattedMessage id="event.moment.add" />
            </Button>
          }
        />
      ) : null}
    </div>
  )
}

/** The minute on a slider over the match's length; leaving it unset is always fine. */
function MinuteField({
  value,
  max,
  onChange,
}: {
  value: number | null
  max: number
  onChange: (value: number | null) => void
}) {
  const intl = useIntl()
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <Slider
            label={intl.formatMessage({ id: 'event.minute' })}
            value={value}
            min={1}
            max={max}
            restAt={1}
            testId="event-minute"
            onValueChange={onChange}
          />
        </div>
        {value === null ? (
          <span className="size-11 shrink-0" />
        ) : (
          <IconButton
            label={intl.formatMessage({ id: 'event.minute.clear' })}
            data-testid="event-minute-clear"
            onClick={() => {
              onChange(null)
            }}
          >
            <X aria-hidden="true" className="size-4" />
          </IconButton>
        )}
      </div>
      <p className="text-sm text-text-muted">
        <FormattedMessage
          id={value === null ? 'event.minute.hint' : 'event.minute.range'}
          values={{ max }}
        />
      </p>
    </div>
  )
}

/**
 * Photos or videos of the line, picked here and sent with the upload sheet
 * once the line is saved, where who is in them and a title can be added.
 */
function MediaField({
  files,
  onChange,
}: {
  files: readonly File[]
  onChange: (files: readonly File[]) => void
}) {
  const intl = useIntl()
  const picker = useRef<HTMLInputElement>(null)
  return (
    <div className="flex flex-col gap-2" data-testid="event-media">
      <input
        ref={picker}
        type="file"
        multiple
        accept={mediaAccept}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const picked = [...(event.currentTarget.files ?? [])]
          event.currentTarget.value = ''
          if (picked.length > 0) onChange([...files, ...picked])
        }}
      />
      <Button
        variant="ghost"
        className="self-start px-0"
        data-testid="event-media-pick"
        onClick={() => {
          picker.current?.click()
        }}
      >
        <ImagePlus aria-hidden="true" className="size-4" />
        <FormattedMessage id="event.media.add" />
      </Button>
      {files.length === 0 ? null : (
        <ul className="flex flex-wrap gap-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${String(index)}`}
              className="flex min-h-9 max-w-full items-center gap-1 rounded-full border border-border pl-3 text-sm"
            >
              <span className="min-w-0 truncate">{file.name}</span>
              <IconButton
                label={intl.formatMessage({ id: 'event.media.remove' }, { name: file.name })}
                className="size-9"
                onClick={() => {
                  onChange(files.filter((_, at) => at !== index))
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {files.length === 0 ? null : (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="event.media.hint" />
        </p>
      )}
    </div>
  )
}
