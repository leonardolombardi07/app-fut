import {
  attributesIn,
  detailValue,
  groupValue,
  groupsFor,
  neutralScore,
  overallOf,
  setDetail,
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
import { Slider } from '@/components/ui/slider'
import { setAttributes } from '@/lib/data'
import { useSettled } from '../use-settled'

function GroupEditor({
  group,
  attributes,
  onChange,
}: {
  group: AttributeGroup
  attributes: Attributes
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
            value={groupValue(attributes, group)}
            restAt={neutralScore}
            testId={`attribute-${group}`}
            onValueChange={(value) => {
              onChange(group, (from) => setGroup(from, group, skillScore(value)))
            }}
          />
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
            <Slider
              key={detail.name}
              size="sm"
              label={intl.formatMessage({ id: `attribute.${detail.name}` })}
              value={detailValue(attributes, group, detail.name)}
              restAt={neutralScore}
              testId={`attribute-${detail.name}`}
              onValueChange={(value) => {
                onChange(`${group}/${detail.name}`, (from) =>
                  setDetail(from, group, detail.name, skillScore(value)),
                )
              }}
            />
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
 * The attributes as controls: one overall number first, then the main groups,
 * and the details of a group only when asked. Controlled: it shows `attributes`
 * and hands every change to `onChange`.
 */
export function AttributeFields({
  attributes,
  position,
  onChange,
}: {
  attributes: Attributes
  position: Position
  onChange: (next: Attributes) => void
}) {
  const intl = useIntl()
  /*
   * The control in hand and the attributes as it found them. Computing from
   * there means sliding to an end and back does not flatten the profile.
   */
  const [held, setHeld] = useState<{ control: string; from: Attributes; to: Attributes }>()

  function change(control: string, edit: (from: Attributes) => Attributes): void {
    /* An undo or someone else's edit since then is where the hand starts now. */
    const continues =
      held?.control === control && JSON.stringify(held.to) === JSON.stringify(attributes)
    const from = continues ? held.from : attributes
    const to = edit(from)
    setHeld({ control, from, to })
    onChange(to)
  }

  return (
    <div className="flex flex-col gap-2" data-testid="attribute-editor">
      <div className="rounded-xl bg-surface-muted px-3 py-1">
        <Slider
          label={intl.formatMessage({ id: 'attribute.overall' })}
          value={overallOf(attributes, position)}
          restAt={neutralScore}
          testId="attribute-overall"
          onValueChange={(value) => {
            change('overall', (from) => setOverall(from, position, skillScore(value)))
          }}
        />
      </div>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="attribute.hint" />
      </p>
      <ul className="divide-y divide-border">
        {groupsFor(position).map((group) => (
          <GroupEditor key={group} group={group} attributes={attributes} onChange={change} />
        ))}
      </ul>
    </div>
  )
}

/**
 * Edit a member's attributes, saving as they are used.
 *
 * Remount it (a `key`) to edit someone else: it holds the edit in hand.
 */
export function AttributeEditor({
  membership,
  player,
}: {
  membership: Membership
  player: Player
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
      onChange={(next) => {
        setDraft(next)
        settle(next)
      }}
    />
  )
}
