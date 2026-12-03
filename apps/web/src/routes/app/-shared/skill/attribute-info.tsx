import {
  attributeKey,
  attributesIn,
  rankByAttribute,
  type AttributeRef,
  type GroupId,
  type PlayerId,
} from '@repo/domain'
import { CircleHelp, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { Popover } from '@/components/ui/popover'
import { SidePanel } from '@/components/ui/side-panel'
import { Tooltip } from '@/components/ui/tooltip'
import { useMemberships, usePlayers } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useOpenSide, useSideGroupId } from '../player-peek'
import { PlayerRow } from '../player-row'
import { ScoreChip } from './score-chip'

/** The attribute's name as shown everywhere else. */
export function attributeName(intl: IntlShape, attribute: AttributeRef): string {
  return attribute.kind === 'group'
    ? intl.formatMessage({ id: `attribute.group.${attribute.group}` })
    : intl.formatMessage({ id: `attribute.${attribute.name}` })
}

/**
 * The "?" beside an attribute's name. Pressing it opens everything about the
 * attribute (its meaning, its weight and the group's ranking) beside the
 * screen, or stacked in the panel it sits in; resting a mouse on it shows the
 * one-line summary first. A mouse finds it by hovering what it is about
 * (`reveal-on-hover`); on touch it always shows. Where there is nowhere to
 * open (`inline`, or outside a group), it opens a card that says it all.
 */
export function AttributeHelp({
  attribute,
  onMore,
  inline = false,
  className,
}: {
  attribute: AttributeRef
  /** Opens the attribute stacked in the panel it sits in. Left out, it opens beside the screen. */
  onMore?: ((attribute: AttributeRef) => void) | undefined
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
  const key = attributeKey(attribute)
  const [open, setOpen] = useState(false)
  const more =
    onMore ??
    (inline || openSide === undefined || groupId === undefined
      ? undefined
      : (shown: AttributeRef) => {
          openSide(`attribute:${attributeKey(shown)}`, (close) => (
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
            <FormattedMessage id={`attribute.summary.${key}`} />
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
          <FormattedMessage id={`attribute.summary.${key}`} />
        </p>
        <p className="text-text-muted">
          <FormattedMessage id={`attribute.about.${key}`} />
        </p>
      </div>
    </Popover>
  )
}

const medals = ['text-medal-gold', 'text-medal-silver', 'text-medal-bronze'] as const

/** Everyone in the group rated for the attribute, best first, sharing places on ties. */
function Ranking({
  groupId,
  attribute,
  highlight,
}: {
  groupId: GroupId
  attribute: AttributeRef
  highlight: PlayerId | undefined
}) {
  const intl = useIntl()
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  const places = useMemo(
    () =>
      rankByAttribute(
        memberships.map((membership) => ({
          id: membership.playerId,
          attributes: membership.attributes,
        })),
        attribute,
      ),
    [memberships, attribute],
  )
  if (places.length === 0) {
    return <EmptyState title={intl.formatMessage({ id: 'attribute.info.ranking.empty' })} />
  }
  return (
    <ol className="flex flex-col divide-y divide-border" data-testid="attribute-ranking">
      {places.map(({ id, value, place }) => {
        const player = players.get(id)
        if (!player) return null
        const medal = medals[place - 1]
        const mine = id === highlight
        return (
          <PlayerRow
            key={id}
            player={player}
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
                {medal === undefined ? (
                  intl.formatNumber(place)
                ) : (
                  <>
                    <Trophy aria-hidden="true" className={cn('size-5', medal)} />
                    <span className="sr-only">{intl.formatNumber(place)}</span>
                  </>
                )}
              </span>
            }
            trailing={<ScoreChip value={value} />}
          />
        )
      })}
    </ol>
  )
}

/**
 * All about one attribute: what it is, what it weighs in its group, and who
 * in the group is best at it. The body of the panel, and of a view stacked in
 * another panel.
 */
export function AttributeDetails({
  groupId,
  attribute,
  highlight,
}: {
  groupId: GroupId
  attribute: AttributeRef
  /** The player being looked at, marked in the ranking. */
  highlight?: PlayerId | undefined
}) {
  const intl = useIntl()
  const key = attributeKey(attribute)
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
          <FormattedMessage id={`attribute.summary.${key}`} />
        </p>
      </section>
      <section className="flex flex-col gap-1">
        <h3 className="text-lg font-semibold">
          <FormattedMessage id="attribute.info.about" />
        </h3>
        <p className="text-text-muted">
          <FormattedMessage id={`attribute.about.${key}`} />
        </p>
        {weight === undefined ? null : (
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
      <section className="flex flex-col gap-1">
        <h3 className="text-lg font-semibold">
          <FormattedMessage id="attribute.info.ranking" />
        </h3>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="attribute.info.ranking.hint" />
        </p>
        <Ranking groupId={groupId} attribute={attribute} highlight={highlight} />
      </section>
    </div>
  )
}

/** What sits above the attribute's name: the group it belongs to, or that it is a group. */
export function attributeKicker(intl: IntlShape, attribute: AttributeRef): string {
  return attribute.kind === 'group'
    ? intl.formatMessage({ id: 'attribute.info.kicker.group' })
    : intl.formatMessage(
        { id: 'attribute.info.kicker.detail' },
        { group: intl.formatMessage({ id: `attribute.group.${attribute.group}` }) },
      )
}

/**
 * One attribute beside the page, in a column the reader can widen and that
 * leaves the page usable; on a phone it comes up as a sheet. The host puts it
 * at the end of its page-level row, as with any side panel.
 */
export function AttributePanel({
  groupId,
  attribute,
  highlight,
  onClose,
}: {
  groupId: GroupId
  attribute: AttributeRef
  highlight?: PlayerId | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  return (
    <SidePanel
      open
      onClose={onClose}
      title={attributeName(intl, attribute)}
      kicker={attributeKicker(intl, attribute)}
      labels={{
        close: intl.formatMessage({ id: 'common.close' }),
        resize: intl.formatMessage({ id: 'attribute.info.resize' }),
      }}
      testId="attribute-panel"
    >
      <AttributeDetails groupId={groupId} attribute={attribute} highlight={highlight} />
    </SidePanel>
  )
}
