import {
  attributeKey,
  attributesIn,
  overallOf,
  rankByAttribute,
  type AttributeRef,
  type Attributes,
  type GroupId,
  type PlayerId,
  type Position,
  type SkillScore,
} from '@repo/domain'
import { CircleHelp, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { EmptyState } from '@/components/ui/empty-state'
import { Popover } from '@/components/ui/popover'
import { Tooltip } from '@/components/ui/tooltip'
import { coreSubject, useMemberships, usePlayers } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useOpenSide, useSideGroupId } from '../player-peek'
import { PlayerRow } from '../player-row'
import { SideView } from '../side-view'
import { GuideHelp } from './attribute-guide/guide-help'
import { ScoreChip } from './score-chip'

/**
 * What a "?" explains: an attribute, or the overall they make. Kept here and
 * not in the domain: the overall is not an attribute a player is rated in.
 */
export type Explained = AttributeRef | { kind: 'overall' }

export function attributeName(intl: IntlShape, attribute: Explained): string {
  switch (attribute.kind) {
    case 'overall':
      return intl.formatMessage({ id: 'attribute.overall' })
    case 'group':
      return intl.formatMessage({ id: `attribute.group.${attribute.group}` })
    case 'detail':
      return intl.formatMessage({ id: `attribute.${attribute.name}` })
  }
}

/** Names what is explained in test ids and panel keys. */
export function explainedKey(attribute: Explained): string {
  return attribute.kind === 'overall' ? 'overall' : attributeKey(attribute)
}

function Summary({ attribute }: { attribute: Explained }) {
  return attribute.kind === 'overall' ? (
    <FormattedMessage id="attribute.hint" />
  ) : (
    <FormattedMessage id={`attribute.summary.${attributeKey(attribute)}`} />
  )
}

function About({ attribute }: { attribute: Explained }) {
  return attribute.kind === 'overall' ? (
    <FormattedMessage id="attribute.info.overall.about" />
  ) : (
    <FormattedMessage id={`attribute.about.${attributeKey(attribute)}`} />
  )
}

/**
 * Someone not in the group yet, as the form that adds them has them: where
 * they would stand among the group, ranked with everyone else.
 */
export type RankingCandidate = {
  name: string
  initials: string
  /** A picture picked on this device, not uploaded yet. */
  photo?: string | undefined
  attributes: Attributes
  position: Position | undefined
}

/**
 * A mouse finds it by hovering what it is about (`reveal-on-hover`); on touch
 * it always shows. Where there is nowhere to open (`inline`, or outside a
 * group), it opens a card that says it all.
 */
export function AttributeHelp<Subject extends Explained>({
  attribute,
  onMore,
  inline = false,
  className,
}: {
  attribute: Subject
  /** Opens the attribute stacked in the panel it sits in. Left out, it opens beside the screen. */
  onMore?: ((attribute: Subject) => void) | undefined
  /**
   * Inside a sheet or a panel of its own, a view beside the screen would
   * open behind it: the card explains it in place instead.
   */
  inline?: boolean
  className?: string
}) {
  const intl = useIntl()
  const openSide = useOpenSide()
  const groupId = useSideGroupId()
  const name = attributeName(intl, attribute)
  const key = explainedKey(attribute)
  const [open, setOpen] = useState(false)
  const more =
    onMore ??
    (inline || openSide === undefined || groupId === undefined
      ? undefined
      : (shown: Subject) => {
          openSide(`attribute:${explainedKey(shown)}`, (close) => (
            <AttributePanel groupId={groupId} attribute={shown} onClose={close} />
          ))
        })
  const buttonClass = cn(
    'reveal-on-hover relative inline-flex size-5 shrink-0 items-center justify-center rounded-full text-text-muted hover:text-text',
    /* A finger needs 44px; the icon stays small in the line of text. */
    'after:absolute after:-inset-3',
    className,
  )
  const label = intl.formatMessage({ id: 'attribute.info.help' }, { attribute: name })
  const icon = <CircleHelp aria-hidden="true" className="size-4" />

  if (more !== undefined) {
    return (
      <Tooltip
        card={
          <p className="text-sm">
            <Summary attribute={attribute} />
          </p>
        }
      >
        <button
          type="button"
          aria-label={label}
          data-testid={`attribute-help-${key}`}
          className={buttonClass}
          onClick={(event) => {
            /* Inside a <summary> a click would also fold the details. */
            event.preventDefault()
            more(attribute)
          }}
        >
          {icon}
        </button>
      </Tooltip>
    )
  }
  return (
    <Popover
      title={name}
      align="start"
      openOnHover
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button
          type="button"
          aria-label={label}
          data-testid={`attribute-help-${key}`}
          /* Inside a <summary> a click would also fold the details; it only opens the card. */
          onClick={(event) => {
            event.preventDefault()
          }}
          className={buttonClass}
        >
          {icon}
        </button>
      }
    >
      <div className="flex flex-col gap-2 text-sm">
        <p>
          <Summary attribute={attribute} />
        </p>
        <p className="text-text-muted">
          <About attribute={attribute} />
        </p>
      </div>
    </Popover>
  )
}

const medals = ['text-medal-gold', 'text-medal-silver', 'text-medal-bronze'] as const

type Place = { id: PlayerId | 'candidate'; value: SkillScore; place: number }

/** Best first, sharing places on ties, as the domain ranks one attribute. */
function placesOf(entries: readonly { id: Place['id']; value: SkillScore | null }[]): Place[] {
  const rated = entries.flatMap(({ id, value }) => (value === null ? [] : [{ id, value }]))
  rated.sort((a, b) => b.value - a.value)
  const places: Place[] = []
  for (const [index, entry] of rated.entries()) {
    const previous = places.at(-1)
    places.push({ ...entry, place: previous?.value === entry.value ? previous.place : index + 1 })
  }
  return places
}

function Medal({ place }: { place: number }) {
  const intl = useIntl()
  const medal = medals[place - 1]
  return medal === undefined ? (
    intl.formatNumber(place)
  ) : (
    <>
      <Trophy aria-hidden="true" className={cn('size-5', medal)} />
      <span className="sr-only">{intl.formatNumber(place)}</span>
    </>
  )
}

/** Best first, sharing places on ties. */
function Ranking({
  groupId,
  attribute,
  highlight,
  candidate,
  linked,
}: {
  groupId: GroupId
  attribute: Explained
  highlight: PlayerId | undefined
  candidate: RankingCandidate | undefined
  linked: boolean
}) {
  const intl = useIntl()
  const memberships = useMemberships(groupId)
  const players = usePlayers([coreSubject(groupId)])
  const places = useMemo(() => {
    const others = memberships.map((membership) => ({
      id: membership.playerId,
      attributes: membership.attributes,
      position: players.get(membership.playerId)?.position,
    }))
    const everyone =
      candidate === undefined ? others : [...others, { ...candidate, id: 'candidate' as const }]
    if (attribute.kind !== 'overall') return rankByAttribute<Place['id']>(everyone, attribute)
    /* Each at their own position, as the line under the slider reads it. */
    return placesOf(
      everyone.map((each) => ({ id: each.id, value: overallOf(each.attributes, each.position) })),
    )
  }, [memberships, players, attribute, candidate])
  if (places.length === 0) {
    return <EmptyState title={intl.formatMessage({ id: 'attribute.info.ranking.empty' })} />
  }
  return (
    <ol className="flex flex-col divide-y divide-border" data-testid="attribute-ranking">
      {places.map(({ id, value, place }) => {
        if (id === 'candidate') {
          if (candidate === undefined) return null
          return (
            <li
              key={id}
              className="-mx-2 flex min-h-14 items-center gap-3 rounded-xl bg-surface-muted px-2 py-2"
              data-testid="attribute-ranking-candidate"
            >
              <span className="flex w-8 shrink-0 justify-center font-semibold text-text tabular-nums">
                <Medal place={place} />
              </span>
              <Avatar initials={candidate.initials} src={candidate.photo} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{candidate.name}</p>
                <p className="truncate text-sm font-semibold text-text">
                  <FormattedMessage id="attribute.info.ranking.candidate" />
                </p>
              </div>
              <ScoreChip value={value} />
            </li>
          )
        }
        const player = players.get(id)
        if (!player) return null
        const mine = id === highlight
        return (
          <PlayerRow
            key={id}
            player={player}
            linked={linked}
            {...(mine
              ? {
                  detail: (
                    <span className="font-semibold text-text">
                      <FormattedMessage id="attribute.info.ranking.you" />
                    </span>
                  ),
                }
              : {})}
            leading={
              <span
                className={cn(
                  'flex w-8 shrink-0 justify-center font-semibold text-text-muted tabular-nums',
                  mine && 'text-text',
                )}
              >
                <Medal place={place} />
              </span>
            }
            trailing={<ScoreChip value={value} />}
          />
        )
      })}
    </ol>
  )
}

/** The body of the panel, and of a view stacked in another panel. */
export function AttributeDetails({
  groupId,
  attribute,
  highlight,
  candidate,
  linked = true,
}: {
  groupId: GroupId
  attribute: Explained
  highlight?: PlayerId | undefined
  /** Someone being added: ranked with the group, live as their numbers change. */
  candidate?: RankingCandidate | undefined
  /** Off where following a player's link would leave unsaved work behind. */
  linked?: boolean
}) {
  const intl = useIntl()
  const key = explainedKey(attribute)
  const weight =
    attribute.kind === 'detail'
      ? attributesIn(attribute.group).find((detail) => detail.name === attribute.name)?.weight
      : undefined
  return (
    <div className="flex flex-col gap-6" data-testid={`attribute-details-${key}`}>
      <section className="flex flex-col gap-1">
        <h3 className="text-lg font-semibold">
          <FormattedMessage id="attribute.info.summary" />
        </h3>
        <p className="text-text-muted">
          <Summary attribute={attribute} />
        </p>
      </section>
      <section className="flex flex-col gap-1">
        <h3 className="text-lg font-semibold">
          <FormattedMessage id="attribute.info.about" />
        </h3>
        <p className="text-text-muted">
          <About attribute={attribute} />
        </p>
        {weight === undefined || attribute.kind === 'overall' ? null : (
          <p className="text-sm text-text-muted">
            <FormattedMessage
              id="attribute.info.weight"
              values={{
                share: weight / 100,
                group: intl.formatMessage({ id: `attribute.group.${attribute.group}` }),
              }}
            />
          </p>
        )}
      </section>
      <section className="flex flex-col items-start gap-1">
        <h3 className="text-lg font-semibold">
          <FormattedMessage id="attribute.info.rate" />
        </h3>
        <p className="text-text-muted">
          <FormattedMessage id="attribute.info.rate.hint" />
        </p>
        {/* Opens at this attribute's group, unfolded, with its example on the pitch; the overall at the scale. */}
        <GuideHelp
          look="link"
          target={attribute.kind === 'overall' ? 'scale' : attribute.group}
          className="-ml-4"
        />
      </section>
      <section className="flex flex-col gap-1">
        <h3 className="text-lg font-semibold">
          <FormattedMessage id="attribute.info.ranking" />
        </h3>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="attribute.info.ranking.hint" />
        </p>
        <Ranking
          groupId={groupId}
          attribute={attribute}
          highlight={highlight}
          candidate={candidate}
          linked={linked}
        />
      </section>
    </div>
  )
}

export function attributeKicker(intl: IntlShape, attribute: Explained): string {
  switch (attribute.kind) {
    case 'overall':
      return intl.formatMessage({ id: 'attribute.info.kicker.overall' })
    case 'group':
      return intl.formatMessage({ id: 'attribute.info.kicker.group' })
    case 'detail':
      return intl.formatMessage(
        { id: 'attribute.info.kicker.detail' },
        { group: intl.formatMessage({ id: `attribute.group.${attribute.group}` }) },
      )
  }
}

/** The host puts it at the end of its page-level row, as with any side panel. */
export function AttributePanel({
  groupId,
  attribute,
  highlight,
  onClose,
}: {
  groupId: GroupId
  attribute: Explained
  highlight?: PlayerId | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  return (
    <SideView
      onClose={onClose}
      title={attributeName(intl, attribute)}
      kicker={attributeKicker(intl, attribute)}
      testId="attribute-panel"
    >
      <AttributeDetails groupId={groupId} attribute={attribute} highlight={highlight} />
    </SideView>
  )
}
