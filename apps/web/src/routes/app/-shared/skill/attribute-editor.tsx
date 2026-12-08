import {
  AttributeLink,
  attributesIn,
  detailValue,
  editDetail,
  groupValue,
  groupsFor,
  neutralScore,
  overallOf,
  setGroup,
  setOverall,
  simplifyGroup,
  skillScore,
  type AttributeGroup,
  type Attributes,
  type Membership,
  type Player,
  type Position,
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
import { AttributeHelp } from './attribute-info'
import { PlaceInGroup, peerValues, type RatedPeer } from './place-in-group'

/** A group's slider moves that group alone: never another one (architecture.md, attributes). */
function GroupEditor({
  group,
  attributes,
  link,
  peers,
  held,
  onChange,
}: {
  group: AttributeGroup
  attributes: Attributes
  /** For the details only: what a detail does to its group. */
  link: AttributeLink
  peers: readonly RatedPeer[] | undefined
  /** The control last moved: only it shows its place in the group, so the list stays quiet. */
  held: string | undefined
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
            info={<AttributeHelp inline attribute={{ kind: 'group', group }} />}
            value={groupValue(attributes, group)}
            restAt={neutralScore}
            testId={`attribute-${group}`}
            onValueChange={(value) => {
              onChange(group, (from) => setGroup(from, group, skillScore(value)))
            }}
          />
          {peers !== undefined && held === group ? (
            <PlaceInGroup
              value={groupValue(attributes, group)}
              others={peerValues(peers, (peer) => groupValue(peer.attributes, group))}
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
                  <AttributeHelp inline attribute={{ kind: 'detail', group, name: detail.name }} />
                }
                value={detailValue(attributes, group, detail.name)}
                restAt={neutralScore}
                testId={`attribute-${detail.name}`}
                onValueChange={(value) => {
                  onChange(`${group}/${detail.name}`, (from) =>
                    editDetail(from, group, detail.name, skillScore(value), link),
                  )
                }}
              />
              {peers !== undefined && held === `${group}/${detail.name}` ? (
                <PlaceInGroup
                  value={detailValue(attributes, group, detail.name)}
                  others={peerValues(peers, (peer) =>
                    detailValue(peer.attributes, group, detail.name),
                  )}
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
 * How the numbers move together (`AttributeLink`) is the editor's own choice,
 * never saved with the player.
 */
export function AttributeFields({
  attributes,
  position,
  peers,
  onChange,
}: {
  attributes: Attributes
  position: Position | undefined
  /**
   * The rest of the group as the screen already has it, the player being
   * rated left out: each number then says where it sits among theirs.
   */
  peers?: readonly RatedPeer[] | undefined
  onChange: (next: Attributes) => void
}) {
  const intl = useIntl()
  /*
   * The control in hand and the attributes as it found them. Computing from
   * there means sliding to an end and back does not flatten the profile.
   */
  const [held, setHeld] = useState<{ control: string; from: Attributes; to: Attributes }>()
  const [link, setLink] = useState<AttributeLink>('follow')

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
          help={intl.formatMessage({ id: 'attribute.hint' })}
          value={overallOf(attributes, position)}
          restAt={neutralScore}
          testId="attribute-overall"
          onValueChange={(value) => {
            change('overall', (from) => setOverall(from, position, skillScore(value)))
          }}
        />
        {peers === undefined ? null : (
          <PlaceInGroup
            value={overallOf(attributes, position)}
            others={peerValues(peers, (peer) => overallOf(peer.attributes, peer.position))}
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
            link={link}
            peers={peers}
            held={held?.control}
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
