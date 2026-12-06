import {
  aboutKey,
  attributesIn,
  currentReviews,
  detailValue,
  displayName,
  gameDayOf,
  groupValue,
  groupsFor,
  overallOf,
  sameAbout,
  setDetail,
  setGroup,
  simplifyGroup,
  skillScore,
  type AboutHistory,
  type AttributeGroup,
  type Attributes,
  type GroupId,
  type LocalDate,
  type Player,
  type PlayerId,
  type Review,
  type ReviewAbout,
  type SkillScore,
} from '@repo/domain'
import { ArrowLeft, Check, ChevronDown } from 'lucide-react'
import { Suspense, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Combobox, ComboboxMenu, type ComboboxOption } from '@/components/ui/combobox'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import {
  reviewPlayer,
  useGroupInsights,
  useGroups,
  useMemberships,
  useMyReviews,
  usePlayers,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { needlesOf, normalize } from '@/lib/search'
import { SearchBox } from '../data-table/search-box'
import { PlayerAvatar } from '../player-avatar'
import { ScoreChip } from '../skill/score-chip'
import { useAboutLabel } from './about-label'
import { useAboutHistory, useReviewRefusal, type ReviewRefusalOf } from './eligibility'

export type ReviewSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupId: GroupId
  /** Opened from somewhere of no group (Você): the groups the viewer may pick, `groupId` first. */
  groups?: readonly GroupId[]
  /** Straight to one player, and closed once sent. Left out: the list of whoever may be reviewed. */
  playerId?: PlayerId
  /** Who the list offers, in order (a pelada's people). Left out: everyone the viewer may review. */
  playerIds?: readonly PlayerId[]
  /** Opens the list's form on this one rather than on the list. */
  first?: PlayerId
  /** What the reviews are about, prefilled from where the sheet was opened; the reviewer may change it. */
  about?: ReviewAbout
}

/**
 * Review players (architecture.md section 26). From a list, searched by name,
 * with whoever was already reviewed marked, or straight on one player. Each
 * review is sent on its own, confirmed first, so stopping half-way keeps what
 * was sent. After "Enviar" the list moves on to the next person not reviewed
 * yet, and comes back to the list when nobody is left.
 */
export function ReviewSheet(props: ReviewSheetProps) {
  const intl = useIntl()
  const [groupId, setGroupId] = useState(props.groupId)
  const [view, setView] = useState<{ playerId: PlayerId } | 'list'>(() => {
    const opening = props.playerId ?? props.first
    return opening === undefined ? 'list' : { playerId: opening }
  })
  const players = usePlayers()
  const player = view === 'list' ? undefined : players.get(view.playerId)
  const queueTitle =
    props.about?.kind === 'session' ? 'review.sheet.queueTitle' : 'review.sheet.listTitle'

  return (
    <Sheet
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={
        player === undefined
          ? intl.formatMessage({ id: queueTitle })
          : intl.formatMessage({ id: 'review.sheet.title' }, { name: displayName(player) })
      }
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="review-sheet"
    >
      {props.groups !== undefined && props.groups.length > 1 && view === 'list' ? (
        <GroupPicker groups={props.groups} value={groupId} onChange={setGroupId} />
      ) : null}
      <Suspense fallback={<div className="h-40" />}>
        <Body
          key={groupId}
          {...props}
          groupId={groupId}
          view={view}
          onView={setView}
          /* The about the sheet was opened with belongs to its own group. */
          about={groupId === props.groupId ? props.about : undefined}
        />
      </Suspense>
    </Sheet>
  )
}

function GroupPicker({
  groups,
  value,
  onChange,
}: {
  groups: readonly GroupId[]
  value: GroupId
  onChange: (groupId: GroupId) => void
}) {
  const intl = useIntl()
  const all = useGroups()
  const options = groups.flatMap((id): ComboboxOption<GroupId>[] => {
    const group = all.find((row) => row.id === id)
    return group === undefined ? [] : [{ value: id, label: group.name }]
  })
  return (
    <div className="mb-4">
      <Combobox
        label={intl.formatMessage({ id: 'review.pick.group' })}
        options={options}
        value={value}
        onValueChange={onChange}
        data-testid="review-group"
      />
    </div>
  )
}

type BodyProps = Omit<ReviewSheetProps, 'about'> & {
  about: ReviewAbout | undefined
  view: { playerId: PlayerId } | 'list'
  onView: (view: { playerId: PlayerId } | 'list') => void
}

/** Whether a review of the viewer's counts as done for the list: not taken back, about the same thing. */
function reviewedIn(mine: readonly Review[], about: ReviewAbout | undefined) {
  const done = new Map<PlayerId, Review>()
  for (const review of mine) {
    if (review.withdrawnAt !== undefined) continue
    if (about !== undefined && !sameAbout(review.about, about)) continue
    const known = done.get(review.playerId)
    if (known === undefined || review.at > known.at) done.set(review.playerId, review)
  }
  return done
}

function Body({ groupId, playerId, playerIds, about, view, onView, onOpenChange }: BodyProps) {
  const viewer = useViewer()
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  const insights = useGroupInsights(groupId)
  const history = useAboutHistory(groupId, insights)
  const refusal = useReviewRefusal(groupId, insights, history)
  const mine = useMyReviews(groupId, viewer.playerId)
  const reviewed = useMemo(() => reviewedIn(mine, about), [about, mine])

  /* Whoever the viewer may review here: about the prefilled thing, or at all. */
  const candidates = useMemo(() => {
    const pool = playerIds ?? memberships.map((row) => row.playerId)
    const may = pool.flatMap((id) => {
      const player = players.get(id)
      if (player === undefined) return []
      const allowed =
        (about !== undefined && refusal(id, about) === null) ||
        (playerIds === undefined && refusal(id) === null)
      return allowed ? [player] : []
    })
    return playerIds === undefined
      ? may.sort((a, b) => displayName(a).localeCompare(displayName(b)))
      : may
  }, [about, memberships, playerIds, players, refusal])

  const listed = playerId === undefined
  const current = view === 'list' ? undefined : players.get(view.playerId)

  function afterSent(sent: PlayerId) {
    if (!listed) {
      onOpenChange(false)
      return
    }
    /* On to the next one not reviewed yet, after this one; nobody left: back to the list. */
    const at = candidates.findIndex((player) => player.id === sent)
    const order = [...candidates.slice(at + 1), ...candidates.slice(0, Math.max(at, 0))]
    const next = order.find((player) => player.id !== sent && !reviewed.has(player.id))
    onView(next === undefined ? 'list' : { playerId: next.id })
  }

  if (current === undefined) {
    return (
      <PickList
        candidates={candidates}
        reviewed={reviewed}
        onPick={(id) => {
          onView({ playerId: id })
        }}
      />
    )
  }
  const done = candidates.filter((player) => reviewed.has(player.id)).length
  return (
    <div className="flex flex-col gap-4">
      {listed ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2"
            onClick={() => {
              onView('list')
            }}
            data-testid="review-back"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            <FormattedMessage id="review.pick.back" />
          </Button>
          <span className="text-sm text-text-muted tabular-nums">
            <FormattedMessage
              id="review.session.progress"
              values={{ done, total: candidates.length }}
            />
          </span>
        </div>
      ) : null}
      <PlayerReview
        key={current.id}
        groupId={groupId}
        player={current}
        about={about}
        history={history}
        refusal={refusal}
        onSent={() => {
          afterSent(current.id)
        }}
      />
    </div>
  )
}

/** Everyone to review, found by name, with who was reviewed already marked. */
function PickList({
  candidates,
  reviewed,
  onPick,
}: {
  candidates: readonly Player[]
  reviewed: ReadonlyMap<PlayerId, Review>
  onPick: (playerId: PlayerId) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const [query, setQuery] = useState('')
  const needles = needlesOf(query)
  const shown = candidates.filter((player) => {
    const name = normalize(displayName(player))
    return needles.every((needle) => name.includes(needle))
  })
  const done = candidates.filter((player) => reviewed.has(player.id)).length

  if (candidates.length === 0) {
    return (
      <p className="text-text-muted" data-testid="review-nobody">
        <FormattedMessage id="review.pick.nobody" />
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text-muted">
        {done === candidates.length ? (
          <FormattedMessage id="review.pick.allDone" />
        ) : (
          <FormattedMessage id="review.session.body" />
        )}
      </p>
      <div className="relative">
        <SearchBox
          query={query}
          onQueryChange={setQuery}
          testId="review-search"
          label={intl.formatMessage({ id: 'review.pick.search' })}
          placeholder={intl.formatMessage({ id: 'review.pick.placeholder' })}
        />
      </div>
      <p className="text-sm text-text-muted tabular-nums">
        <FormattedMessage
          id="review.session.progress"
          values={{ done, total: candidates.length }}
        />
      </p>
      {shown.length === 0 ? (
        <p className="text-text-muted">
          <FormattedMessage id="review.pick.empty" />
        </p>
      ) : (
        <ul className="-mx-2 flex flex-col" data-testid="review-pick-list">
          {shown.map((player) => {
            const review = reviewed.get(player.id)
            return (
              <li key={player.id}>
                <button
                  type="button"
                  className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-surface-muted focus-visible:bg-surface-muted"
                  onClick={() => {
                    onPick(player.id)
                  }}
                  data-testid={`review-pick-${player.id}`}
                >
                  <PlayerAvatar player={player} size="sm" zoomable={false} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{displayName(player)}</span>
                    <span className="text-sm text-text-muted">
                      <FormattedMessage id={`position.${player.position ?? 'none'}`} />
                      {review === undefined ? null : (
                        <>
                          {dot}
                          <FormattedMessage
                            id="review.pick.reviewedOn"
                            values={{ date: format.date(review.at) }}
                          />
                        </>
                      )}
                    </span>
                  </span>
                  {review === undefined ? null : (
                    <>
                      <ScoreChip value={review.overall} size="sm" />
                      <Badge tone="positive">
                        <Check aria-hidden="true" className="mr-1 size-3" />
                        <FormattedMessage id="review.pick.reviewed" />
                      </Badge>
                    </>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

type Draft = {
  /** `null` until the reviewer gives one, or the attributes give one. */
  overall: SkillScore | null
  /** The main score follows the attributes until the reviewer moves it. */
  followsAttributes: boolean
  withAttributes: boolean
  attributes: Attributes
}

const emptyDraft: Draft = {
  overall: null,
  followsAttributes: true,
  withAttributes: false,
  attributes: {},
}

/** The main score to send: the reviewer's own, else what the attributes add up to. */
function overallOfDraft(draft: Draft, player: Player): SkillScore | null {
  if (!draft.followsAttributes || !draft.withAttributes) return draft.overall
  return overallOf(draft.attributes, player.position) ?? draft.overall
}

/** How many recent peladas a link may name: older ones are rarely what someone means. */
const recentPeladas = 6

/**
 * What the review may be about, for this player: what the sheet was opened
 * from, an overall impression, the recent peladas and the championships both
 * took part in, and inside the pelada or championship in hand (`anchor`) its
 * games or its days. Only what the API would accept.
 */
function useAboutOptions(
  groupId: GroupId,
  player: Player,
  prefill: ReviewAbout | undefined,
  anchor: ReviewAbout | undefined,
  history: AboutHistory,
  refusal: ReviewRefusalOf,
): (ReviewAbout | undefined)[] {
  return useMemo(() => {
    const options: (ReviewAbout | undefined)[] = []
    function add(about: ReviewAbout | undefined) {
      if (options.some((known) => sameAbout(known, about))) return
      if (refusal(player.id, about) !== null) return
      options.push(about)
    }
    /* The pelada or championship in hand, so its games or days are offered too. */
    const match =
      anchor?.kind === 'match'
        ? history.matches.find((row) => row.id === anchor.matchId)
        : undefined
    const sessionId =
      anchor?.kind === 'session'
        ? anchor.sessionId
        : match?.context.kind === 'session'
          ? match.context.sessionId
          : undefined
    const competitionId =
      anchor?.kind === 'competition' || anchor?.kind === 'day'
        ? anchor.competitionId
        : match?.context.kind === 'competition'
          ? match.context.competitionId
          : undefined

    add(prefill)
    add(undefined)
    const peladas = [...history.sessions]
      .filter((session) => session.status === 'finished')
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
      .map((session): ReviewAbout => ({ kind: 'session', sessionId: session.id }))
      .filter((about) => refusal(player.id, about) === null)
      .slice(0, recentPeladas)
    for (const about of peladas) add(about)
    if (sessionId !== undefined) {
      add({ kind: 'session', sessionId })
      for (const row of history.matches) {
        if (row.context.kind === 'session' && row.context.sessionId === sessionId)
          add({ kind: 'match', matchId: row.id })
      }
    }
    for (const competition of history.competitions) {
      if (competition.groupId !== groupId) continue
      add({ kind: 'competition', competitionId: competition.id })
      if (competition.id !== competitionId) continue
      const days = new Set<LocalDate>()
      for (const row of history.matches) {
        if (row.context.kind !== 'competition' || row.context.competitionId !== competition.id)
          continue
        if (row.status !== 'finished') continue
        const day = gameDayOf(row, competition.timeZone)
        if (day !== null) days.add(day)
      }
      for (const date of [...days].sort().reverse())
        add({ kind: 'day', competitionId: competition.id, date })
    }
    return options
  }, [anchor, groupId, history, player.id, prefill, refusal])
}

function PlayerReview({
  groupId,
  player,
  about: prefill,
  history,
  refusal,
  onSent,
}: {
  groupId: GroupId
  player: Player
  about: ReviewAbout | undefined
  history: AboutHistory
  refusal: ReviewRefusalOf
  onSent: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const mine = useMyReviews(groupId, viewer.playerId)
  const label = useAboutLabel(groupId)
  const [chosen, setChosen] = useState<ReviewAbout | undefined>(prefill)
  const options = useAboutOptions(groupId, player, prefill, chosen ?? prefill, history, refusal)
  /* What was chosen, if the API still takes it; else the first thing it does. */
  const about = options.some((option) => sameAbout(option, chosen)) ? chosen : options[0]
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [sending, setSending] = useState(false)
  const previous = currentReviews(mine.filter((review) => review.playerId === player.id))[0]
  const overall = overallOfDraft(draft, player)
  const following =
    draft.withAttributes &&
    draft.followsAttributes &&
    overallOf(draft.attributes, player.position) !== null

  async function send() {
    if (overall === null) return
    setSending(true)
    const sent = await reviewPlayer({
      groupId,
      playerId: player.id,
      ...(about === undefined ? {} : { about }),
      overall,
      attributes: draft.withAttributes ? draft.attributes : {},
    })
    setSending(false)
    if (sent) onSent()
  }

  function setAttributes(attributes: Attributes) {
    setDraft({ ...draft, attributes })
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <PlayerAvatar player={player} size="lg" />
        <div className="flex min-w-0 flex-col">
          <p className="truncate text-lg font-semibold">{displayName(player)}</p>
          <p className="text-sm text-text-muted">
            <FormattedMessage id={`position.${player.position ?? 'none'}`} />
          </p>
          {previous === undefined ? null : (
            <p className="text-sm text-text-muted" data-testid="review-previous">
              <FormattedMessage
                id="review.sheet.lastMine"
                values={{ score: format.score(previous.overall), date: format.date(previous.at) }}
              />
            </p>
          )}
        </div>
      </div>

      {/* Discreet: one line, prefilled from where the sheet was opened. */}
      <div className="flex flex-wrap items-center gap-x-1 text-sm text-text-muted">
        <span>
          <FormattedMessage id="review.about.label" />
        </span>
        {options.length > 1 ? (
          <ComboboxMenu
            label={intl.formatMessage({ id: 'review.about.choose' })}
            options={options.map((option) => ({ value: aboutKey(option), label: label(option) }))}
            value={aboutKey(about)}
            onValueChange={(key) => {
              setChosen(options.find((option) => aboutKey(option) === key))
            }}
            testId="review-about"
            trigger={
              <Button
                variant="ghost"
                size="sm"
                className="px-1.5 text-text"
                data-testid="review-about"
              >
                {label(about)}
                <span className="sr-only">
                  <FormattedMessage id="review.about.change" />
                </span>
                <ChevronDown aria-hidden="true" className="size-4" />
              </Button>
            }
          />
        ) : (
          <span className="text-text" data-testid="review-about">
            {label(about)}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <Slider
          label={intl.formatMessage({ id: 'review.sheet.overall' })}
          help={intl.formatMessage({ id: 'review.sheet.overallHelp' })}
          required
          value={overall}
          restAt={70}
          onValueChange={(value) => {
            setDraft({ ...draft, overall: skillScore(value), followsAttributes: false })
          }}
          testId="review-overall"
        />
        {following ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="review.sheet.followsAttributes" />
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        <Switch
          label={intl.formatMessage({ id: 'review.sheet.attributes' })}
          description={intl.formatMessage({ id: 'review.sheet.attributesHint' })}
          checked={draft.withAttributes}
          onCheckedChange={(checked) => {
            setDraft({ ...draft, withAttributes: checked })
          }}
        />
        {draft.withAttributes ? (
          <ul className="flex flex-col gap-3" data-testid="review-attributes">
            {groupsFor(player.position).map((group) => (
              <GroupInput
                key={group}
                group={group}
                attributes={draft.attributes}
                onChange={setAttributes}
              />
            ))}
          </ul>
        ) : null}
      </div>

      <p className="text-sm text-text-muted">
        <FormattedMessage id="review.sheet.privacy" />
      </p>

      <SheetFooter>
        <Button
          className="w-full md:ml-auto md:w-auto"
          disabled={overall === null}
          pending={sending}
          onClick={() => {
            void send()
          }}
          data-testid="review-send"
        >
          <FormattedMessage id="review.sheet.send" />
        </Button>
      </SheetFooter>
    </div>
  )
}

/** One group: a number, and its details for whoever opens them. */
function GroupInput({
  group,
  attributes,
  onChange,
}: {
  group: AttributeGroup
  attributes: Attributes
  onChange: (attributes: Attributes) => void
}) {
  const intl = useIntl()
  const value = groupValue(attributes, group)
  const detailed = attributes[group]?.kind === 'detailed'
  const name = intl.formatMessage({ id: `attribute.group.${group}` })
  const first = attributesIn(group)[0]?.name
  return (
    <li className="flex flex-col gap-1">
      <Slider
        label={name}
        value={value}
        restAt={70}
        onValueChange={(next) => {
          onChange(setGroup(attributes, group, skillScore(next)))
        }}
        testId={`review-group-${group}`}
      />
      {value === null || first === undefined ? null : (
        <Button
          variant="ghost"
          size="sm"
          className="self-start px-0"
          onClick={() => {
            onChange(
              detailed
                ? simplifyGroup(attributes, group)
                : setDetail(attributes, group, first, value),
            )
          }}
        >
          <FormattedMessage
            id={detailed ? 'review.sheet.simplify' : 'review.sheet.details'}
            values={{ group: name }}
          />
        </Button>
      )}
      {detailed ? (
        <ul className="flex flex-col border-l-2 border-border pl-3">
          {attributesIn(group).map((detail) => (
            <li key={detail.name}>
              <Slider
                label={intl.formatMessage({ id: `attribute.${detail.name}` })}
                size="sm"
                value={detailValue(attributes, group, detail.name)}
                onValueChange={(next) => {
                  onChange(setDetail(attributes, group, detail.name, skillScore(next)))
                }}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}
