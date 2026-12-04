import {
  attributesIn,
  currentReviews,
  displayName,
  groupValue,
  groupsFor,
  overallOf,
  setDetail,
  setGroup,
  simplifyGroup,
  skillScore,
  detailValue,
  type AttributeGroup,
  type Attributes,
  type GroupId,
  type Player,
  type PlayerId,
  type SessionId,
  type SkillScore,
} from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { reviewPlayer, useMyReviews, usePlayers, useSessions, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { PlayerAvatar } from '../player-avatar'

export type ReviewSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupId: GroupId
  /** One player, or everyone to review after a pelada, in order. */
  playerIds: readonly PlayerId[]
  /** The pelada the reviews are about. */
  sessionId?: SessionId
}

/**
 * Review one player, or a pelada's players one after another: a main score,
 * and attributes only for whoever wants to say more. Each review is sent on
 * its own, confirmed first, so stopping half-way keeps what was sent.
 */
export function ReviewSheet({
  open,
  onOpenChange,
  groupId,
  playerIds,
  sessionId,
}: ReviewSheetProps) {
  const intl = useIntl()
  const format = useFormat()
  const players = usePlayers()
  const sessions = useSessions(groupId)
  const session = sessionId === undefined ? undefined : sessions.find((row) => row.id === sessionId)
  const [at, setAt] = useState(0)
  const playerId = playerIds[at]
  const player = playerId === undefined ? undefined : players.get(playerId)
  const queue = playerIds.length > 1

  function next() {
    if (at + 1 < playerIds.length) setAt(at + 1)
    else onOpenChange(false)
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        queue || player === undefined
          ? intl.formatMessage({ id: 'review.sheet.queueTitle' })
          : intl.formatMessage({ id: 'review.sheet.title' }, { name: displayName(player) })
      }
      {...(session === undefined
        ? {}
        : {
            description: intl.formatMessage(
              { id: 'review.sheet.about' },
              { date: format.date(session.startsAt) },
            ),
          })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="review-sheet"
    >
      {player === undefined ? (
        <p className="text-text-muted">
          <FormattedMessage id="review.sheet.nobody" />
        </p>
      ) : (
        <PlayerReview
          key={player.id}
          groupId={groupId}
          player={player}
          {...(sessionId === undefined ? {} : { sessionId })}
          progress={
            queue
              ? intl.formatMessage(
                  { id: 'review.sheet.queueProgress' },
                  { at: at + 1, total: playerIds.length },
                )
              : undefined
          }
          last={at + 1 === playerIds.length}
          onSent={next}
          {...(queue ? { onSkip: next } : {})}
        />
      )}
    </Sheet>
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

function PlayerReview({
  groupId,
  player,
  sessionId,
  progress,
  last,
  onSent,
  onSkip,
}: {
  groupId: GroupId
  player: Player
  sessionId?: SessionId
  progress: string | undefined
  last: boolean
  onSent: () => void
  onSkip?: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const mine = useMyReviews(groupId, viewer.playerId)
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
      ...(sessionId === undefined ? {} : { sessionId }),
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
            <FormattedMessage id={`position.${player.position}`} />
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
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {progress === undefined ? null : (
            <span className="mr-auto text-sm text-text-muted tabular-nums">{progress}</span>
          )}
          {onSkip === undefined ? null : (
            <Button variant="secondary" onClick={onSkip} data-testid="review-skip">
              <FormattedMessage id="review.sheet.skip" />
            </Button>
          )}
          <Button
            disabled={overall === null}
            pending={sending}
            onClick={() => {
              void send()
            }}
            data-testid="review-send"
          >
            <FormattedMessage
              id={onSkip !== undefined && !last ? 'review.sheet.sendNext' : 'review.sheet.send'}
            />
          </Button>
        </div>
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
