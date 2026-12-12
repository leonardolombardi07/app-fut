import {
  AttributeLink,
  attributesIn,
  computedOverall,
  detailValue,
  editDetail,
  editGroup,
  groupValue,
  groupsFor,
  neutralScore,
  overallOf,
  setOverall,
  simplifyGroup,
  skillScore,
  type AttributeGroup,
  type Attributes,
  type Membership,
  type Player,
  type Position,
  type SkillScore,
} from '@repo/domain'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { Slider } from '@/components/ui/slider'
import { setAttributes } from '@/lib/data'
import { useSettled } from '../use-settled'
import { AttributeHelp, type Explained } from './attribute-info'
import { PlaceInGroup, peerValues, type RatedPeer } from './place-in-group'

/**
 * A group's slider moves that group alone: never another one, and the overall
 * only in "Geral acompanha" ("One scale", architecture.md).
 */
function GroupEditor({
  group,
  attributes,
  position,
  link,
  peers,
  held,
  onAbout,
  onChange,
}: {
  group: AttributeGroup
  attributes: Attributes
  position: Position | undefined
  /** Whether the stored overall stays or follows what the groups add up to. */
  link: AttributeLink
  peers: readonly RatedPeer[] | undefined
  /** The control last moved: only it shows its place in the group, so the list stays quiet. */
  held: string | undefined
  onAbout: ((subject: Explained) => void) | undefined
  onChange: (control: string, edit: (from: Attributes) => Attributes) => void
}) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  const detailed = attributes[group]?.kind === 'detailed'
  const name = intl.formatMessage({ id: `attribute.group.${group}` })

  return (
    <li className="py-1">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <Slider
            label={name}
            info={
              <AttributeHelp
                inline={onAbout === undefined}
                attribute={{ kind: 'group', group }}
                onMore={onAbout}
              />
            }
            value={groupValue(attributes, group)}
            restAt={neutralScore}
            testId={`attribute-${group}`}
            onValueChange={(value) => {
              onChange(group, (from) => editGroup(from, group, skillScore(value), link, position))
            }}
          />
          {peers !== undefined && held === group ? (
            <PlaceInGroup
              value={groupValue(attributes, group)}
              others={peerValues(peers, (peer) => groupValue(peer.attributes, group))}
              onOpen={
                onAbout === undefined
                  ? undefined
                  : () => {
                      onAbout({ kind: 'group', group })
                    }
              }
              testId={`attribute-${group}-place`}
            />
          ) : null}
        </div>
        <IconButton
          label={intl.formatMessage(
            { id: open ? 'attribute.details.hide' : 'attribute.details.show' },
            { group: name },
          )}
          aria-expanded={open}
          data-testid={`attribute-${group}-details`}
          onClick={() => {
            setOpen(!open)
          }}
        >
          {open ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
        </IconButton>
      </div>
      {open ? (
        <div className="ml-3 border-l border-border pl-3">
          {attributesIn(group).map((detail) => (
            <div key={detail.name}>
              <Slider
                size="sm"
                label={intl.formatMessage({ id: `attribute.${detail.name}` })}
                info={
                  <AttributeHelp
                    inline={onAbout === undefined}
                    attribute={{ kind: 'detail', group, name: detail.name }}
                    onMore={onAbout}
                  />
                }
                value={detailValue(attributes, group, detail.name)}
                restAt={neutralScore}
                testId={`attribute-${detail.name}`}
                onValueChange={(value) => {
                  onChange(`${group}/${detail.name}`, (from) =>
                    editDetail(from, group, detail.name, skillScore(value), link, position),
                  )
                }}
              />
              {peers !== undefined && held === `${group}/${detail.name}` ? (
                <PlaceInGroup
                  value={detailValue(attributes, group, detail.name)}
                  others={peerValues(peers, (peer) =>
                    detailValue(peer.attributes, group, detail.name),
                  )}
                  onOpen={
                    onAbout === undefined
                      ? undefined
                      : () => {
                          onAbout({ kind: 'detail', group, name: detail.name })
                        }
                  }
                  testId={`attribute-${detail.name}-place`}
                />
              ) : null}
            </div>
          ))}
          {detailed ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange(`${group}/simple`, (from) => simplifyGroup(from, group))
              }}
            >
              <FormattedMessage id="attribute.details.drop" />
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}

/**
 * What the groups add up to at the position, beside the stored overall while
 * the two differ, with the way to take it: the number "Geral acompanha" would
 * have set.
 */
function ComputedOverall({
  attributes,
  position,
  onUse,
}: {
  attributes: Attributes
  position: Position | undefined
  onUse: (value: SkillScore) => void
}) {
  const computed = computedOverall(attributes, position)
  if (computed === null || computed === overallOf(attributes, position)) return null
  return (
    <div
      className="flex items-center justify-between gap-2 pb-1 text-sm text-text-muted"
      data-testid="attribute-overall-computed"
    >
      <FormattedMessage id="attribute.computed" values={{ value: computed }} />
      <Button
        variant="ghost"
        size="sm"
        data-testid="attribute-overall-computed-use"
        onClick={() => {
          onUse(computed)
        }}
      >
        <FormattedMessage id="attribute.computed.use" />
      </Button>
    </div>
  )
}

/**
 * How the numbers move together (`AttributeLink`) is the editor's own choice,
 * never saved with the player.
 */
export function AttributeFields({
  attributes,
  position,
  peers,
  onAbout,
  onChange,
}: {
  attributes: Attributes
  position: Position | undefined
  /**
   * The rest of the group as the screen already has it, the player being
   * rated left out: each number then says where it sits among theirs.
   */
  peers?: readonly RatedPeer[] | undefined
  /**
   * Opens what a number means and the group's ranking in it, where the host
   * has a panel for it: every "?" and every place line lead there. Left out,
   * a "?" explains in a card.
   */
  onAbout?: ((subject: Explained) => void) | undefined
  onChange: (next: Attributes) => void
}) {
  const intl = useIntl()
  /*
   * The control in hand and the attributes as it found them. Computing from
   * there means sliding to an end and back does not flatten the profile.
   */
  const [held, setHeld] = useState<{ control: string; from: Attributes; to: Attributes }>()
  const [link, setLink] = useState<AttributeLink>('keep')

  function change(control: string, edit: (from: Attributes) => Attributes): void {
    /* Attributes that changed since the last move (another edit) are where the hand starts. */
    const continues =
      held?.control === control && JSON.stringify(held.to) === JSON.stringify(attributes)
    const from = continues ? held.from : attributes
    const to = edit(from)
    setHeld({ control, from, to })
    onChange(to)
  }

  return (
    <div className="flex flex-col gap-2" data-testid="attribute-editor">
      <div data-testid="attribute-link">
        <Segmented<AttributeLink>
          label={intl.formatMessage({ id: 'attribute.link' })}
          showLabel
          help={intl.formatMessage({ id: 'attribute.link.help' })}
          value={link}
          onValueChange={setLink}
          options={AttributeLink.options.map((value) => ({
            value,
            label: intl.formatMessage({ id: `attribute.link.${value}` }),
          }))}
        />
      </div>
      <div className="rounded-xl bg-surface-muted px-3 py-1">
        <Slider
          label={intl.formatMessage({ id: 'attribute.overall' })}
          {...(onAbout === undefined
            ? { help: intl.formatMessage({ id: 'attribute.hint' }) }
            : { info: <AttributeHelp attribute={{ kind: 'overall' }} onMore={onAbout} /> })}
          value={overallOf(attributes, position)}
          restAt={neutralScore}
          testId="attribute-overall"
          onValueChange={(value) => {
            change('overall', (from) => setOverall(from, skillScore(value)))
          }}
        />
        <ComputedOverall
          attributes={attributes}
          position={position}
          onUse={(value) => {
            change('overall', (from) => setOverall(from, value))
          }}
        />
        {peers === undefined ? null : (
          <PlaceInGroup
            value={overallOf(attributes, position)}
            others={peerValues(peers, (peer) => overallOf(peer.attributes, peer.position))}
            onOpen={
              onAbout === undefined
                ? undefined
                : () => {
                    onAbout({ kind: 'overall' })
                  }
            }
            testId="attribute-overall-place"
          />
        )}
      </div>
      <ul className="divide-y divide-border">
        {groupsFor(position).map((group) => (
          <GroupEditor
            key={group}
            group={group}
            attributes={attributes}
            position={position}
            link={link}
            peers={peers}
            held={held?.control}
            onAbout={onAbout}
            onChange={change}
          />
        ))}
      </ul>
    </div>
  )
}

/**
 * Remount it (a `key`) to edit someone else: it holds the edit in hand.
 */
export function AttributeEditor({
  membership,
  player,
  peers,
}: {
  membership: Membership
  player: Player
  peers?: readonly RatedPeer[] | undefined
}) {
  const [draft, setDraft] = useState<Attributes>()
  const settle = useSettled((next: Attributes) => {
    void setAttributes({ membershipId: membership.id, attributes: next })
    /* Optimistic, so the stored value is this one from here on. */
    setDraft(undefined)
  })

  return (
    <AttributeFields
      attributes={draft ?? membership.attributes}
      position={player.position}
      peers={peers}
      onChange={(next) => {
        setDraft(next)
        settle(next)
      }}
    />
  )
}
