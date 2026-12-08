import {
  InviteRequirement,
  PersonName,
  fullName,
  initials,
  type Venue,
  type VenueId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Flag, Plus, Trash2, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { ComboboxMenu } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Switch } from '@/components/ui/switch'
import { usePlayers, useViewer } from '@/lib/data'
import { aboutTabById } from '../../../-shared/about-tabs'
import { PlayerRow } from '../../../-shared/player-row'
import { RotationRulesFields } from '../../../-shared/rotation-rules-fields'
import { Section } from '../../../-shared/screen'
import { AvatarChoice, type AvatarKind } from '../../-shared/avatar-choice'
import { EntryPolicyFields } from '../../-shared/entry-policy-fields'
import { FeeField, fees } from '../../-shared/fee-field'
import { GroupColourPicker, IconPicker } from '../../-shared/look-pickers'
import { ShortNameField } from '../../-shared/short-name-field'
import { DayFields, DaysList, maxDays } from './days-field'
import { dayAt, type DayDraft, type GroupDraft, type PartId } from './draft'
import { PictureField } from './picture-field'

export type StepId = 'basico' | PartId

/** In order: the one that makes a group, then the Sobre's tabs it can start with. */
export const stepIds: readonly StepId[] = [
  'basico',
  'dias',
  'rodizio',
  'organizadores',
  'valores',
  'visual',
  'autorizacoes',
]

/* Each part is named and drawn as its Sobre tab is; only the first step is the flow's own. */
export const stepById: Record<StepId, { label: MessageKey; icon: LucideIcon }> = {
  basico: { label: 'newGroup.step.basics', icon: Flag },
  dias: aboutTabById.dias,
  rodizio: aboutTabById.rodizio,
  organizadores: aboutTabById.organizadores,
  valores: aboutTabById.valores,
  visual: aboutTabById.visual,
  autorizacoes: aboutTabById.autorizacoes,
}

export type StepProps = {
  draft: GroupDraft
  onChange: (draft: GroupDraft) => void
  venues: readonly Venue[]
  showError: boolean
  disabled: boolean
  /** Asks for the new-venue sheet; what it makes goes to this day, or starts the first. */
  onNewVenue: (day: DayDraft | undefined) => void
  onGo: (step: StepId) => void
}

/** The name, and where and when the group plays: what every group has, so the least to create one. */
export function BasicsStep({
  draft,
  onChange,
  venues,
  showError,
  disabled,
  onNewVenue,
  onGo,
  named,
}: StepProps & { named: string | undefined }) {
  const intl = useIntl()
  const [main, ...others] = draft.days

  return (
    <div className="flex flex-col gap-6">
      <TextField
        label={intl.formatMessage({ id: 'newGroup.name' })}
        required
        placeholder={intl.formatMessage({ id: 'newGroup.namePlaceholder' })}
        value={draft.name}
        maxLength={40}
        disabled={disabled}
        onChange={(event) => {
          onChange({ ...draft, name: event.target.value })
        }}
        data-testid="group-name"
        {...(showError && named === undefined
          ? { error: intl.formatMessage({ id: 'newGroup.error' }) }
          : {})}
      />
      <Section
        title={intl.formatMessage({ id: 'newGroup.when' })}
        help={intl.formatMessage({ id: 'newGroup.when.help' })}
      >
        {main === undefined ? (
          <Card className="flex flex-col gap-3" data-testid="group-days-empty">
            <p
              className={showError ? 'text-sm text-danger' : 'text-sm text-text-muted'}
              role={showError ? 'alert' : undefined}
            >
              <FormattedMessage id={showError ? 'newGroup.place.error' : 'newGroup.place.empty'} />
            </p>
            <div className="flex flex-wrap gap-2">
              {venues.length === 0 ? null : (
                <ComboboxMenu<VenueId>
                  label={intl.formatMessage({ id: 'newGroup.place.pick' })}
                  options={venues.map((venue) => ({
                    value: venue.id,
                    label: venue.name,
                    detail: intl.formatMessage(
                      { id: 'venue.where' },
                      { neighborhood: venue.neighborhood, city: venue.city },
                    ),
                  }))}
                  value={undefined}
                  disabled={disabled}
                  testId="group-place-add"
                  onValueChange={(venueId) => {
                    const venue = venues.find((row) => row.id === venueId)
                    onChange({ ...draft, days: [dayAt(venueId, venue, undefined)] })
                  }}
                  trigger={
                    <Button data-testid="group-place-add">
                      <Plus aria-hidden="true" className="size-4" />
                      <FormattedMessage id="newGroup.place.pick" />
                    </Button>
                  }
                />
              )}
              <Button
                variant={venues.length === 0 ? 'primary' : 'ghost'}
                disabled={disabled}
                data-testid="group-place-new"
                onClick={() => {
                  onNewVenue(undefined)
                }}
              >
                <FormattedMessage id="newGroup.places.new" />
              </Button>
            </div>
          </Card>
        ) : (
          <Card>
            <DayFields
              day={main}
              venues={venues}
              full={false}
              showError={showError}
              disabled={disabled}
              onChange={(day) => {
                onChange({ ...draft, days: [day, ...others] })
              }}
              onNewVenue={() => {
                onNewVenue(main)
              }}
            />
          </Card>
        )}
        {/* What else a day has, and more days, are one step on: said so, never hidden. */}
        {main === undefined ? null : (
          <Button
            variant="ghost"
            className="self-start"
            disabled={disabled}
            data-testid="group-days-more"
            onClick={() => {
              onGo('dias')
            }}
          >
            <FormattedMessage id="newGroup.when.more" values={{ count: others.length }} />
          </Button>
        )}
      </Section>
    </div>
  )
}

export function DaysStep({ draft, onChange, venues, showError, disabled, onNewVenue }: StepProps) {
  const intl = useIntl()
  return (
    <Section
      title={intl.formatMessage({ id: 'newGroup.days' })}
      help={intl.formatMessage({ id: 'newGroup.days.help' })}
    >
      {draft.days.length === 0 ? (
        <Card>
          <p className="text-sm text-text-muted" data-testid="group-days-none">
            <FormattedMessage id="newGroup.days.empty" />
          </p>
        </Card>
      ) : (
        <DaysList
          days={draft.days}
          venues={venues}
          showError={showError}
          disabled={disabled}
          onChange={(days) => {
            onChange({ ...draft, days })
          }}
          onAdd={() => {
            const last = draft.days.at(-1)
            if (last === undefined || draft.days.length >= maxDays) return
            const venue = venues.find((row) => row.id === last.venueId)
            onChange({ ...draft, days: [...draft.days, dayAt(last.venueId, venue, last)] })
          }}
          onNewVenue={onNewVenue}
        />
      )}
    </Section>
  )
}

export function RotationStep({ draft, onChange, disabled }: StepProps) {
  const intl = useIntl()
  return (
    <Section
      title={intl.formatMessage({ id: 'rotation.title' })}
      help={intl.formatMessage({ id: 'rotation.about.text' })}
    >
      <Card>
        <RotationRulesFields
          testId="new-group-rotation"
          value={draft.rotation}
          disabled={disabled}
          onChange={(rotation) => {
            onChange({ ...draft, rotation })
          }}
        />
      </Card>
    </Section>
  )
}

/** The name as typed: the first word is the first name, the rest the last. */
function personOf(typed: string): { firstName: string; lastName?: string } | undefined {
  const [first, ...rest] = typed.trim().split(/\s+/u)
  const firstName = PersonName.safeParse(first)
  if (!firstName.success) return undefined
  if (rest.length === 0) return { firstName: firstName.data }
  const lastName = PersonName.safeParse(rest.join(' '))
  return lastName.success ? { firstName: firstName.data, lastName: lastName.data } : undefined
}

/**
 * Whoever creates the group is its organizer. Others can be named here: they
 * come in as organizers without an account, and take their profile over
 * through an invite.
 */
export function OrganizersStep({ draft, onChange, disabled }: StepProps) {
  const intl = useIntl()
  const viewer = useViewer()
  const players = usePlayers()
  const me = players.get(viewer.playerId)
  const [typed, setTyped] = useState('')
  const [badName, setBadName] = useState(false)

  function add(): void {
    const person = personOf(typed)
    if (person === undefined) {
      setBadName(true)
      return
    }
    onChange({
      ...draft,
      organizers: [...draft.organizers, { key: crypto.randomUUID(), ...person }],
    })
    setTyped('')
    setBadName(false)
  }

  return (
    <Section
      title={intl.formatMessage({ id: 'group.overview.organizers' })}
      help={intl.formatMessage({ id: 'newGroup.organizers.help' })}
    >
      <Card className="py-1">
        <ul className="divide-y divide-border" data-testid="new-group-organizers">
          {me === undefined ? null : (
            <PlayerRow
              player={me}
              linked={false}
              detail={intl.formatMessage({ id: 'newGroup.organizers.you' })}
            />
          )}
          {draft.organizers.map((organizer) => {
            const name = fullName(organizer)
            return (
              <li key={organizer.key} className="flex min-h-14 items-center gap-3 py-2">
                <Avatar initials={initials(name)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{name}</p>
                  <p className="truncate text-sm text-text-muted">
                    <FormattedMessage id="newGroup.organizers.guest" />
                  </p>
                </div>
                <IconButton
                  label={intl.formatMessage({ id: 'group.overview.organizers.remove' }, { name })}
                  disabled={disabled}
                  data-testid="new-organizer-remove"
                  onClick={() => {
                    onChange({
                      ...draft,
                      organizers: draft.organizers.filter((other) => other.key !== organizer.key),
                    })
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-5" />
                </IconButton>
              </li>
            )
          })}
        </ul>
      </Card>
      <form
        noValidate
        className="@container flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          add()
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'newGroup.organizers.name' })}
          value={typed}
          maxLength={60}
          disabled={disabled}
          data-testid="new-organizer-name"
          onChange={(event) => {
            setTyped(event.target.value)
          }}
          {...(badName ? { error: intl.formatMessage({ id: 'newGroup.organizers.error' }) } : {})}
        />
        <Button
          type="submit"
          variant="secondary"
          className="self-start"
          disabled={disabled || typed.trim() === ''}
          data-testid="new-organizer-add"
        >
          <Plus aria-hidden="true" className="size-4" />
          <FormattedMessage id="newGroup.organizers.add" />
        </Button>
      </form>
    </Section>
  )
}

export function FeesStep({ draft, onChange, disabled }: StepProps) {
  const intl = useIntl()
  const help = {
    monthlyFee: intl.formatMessage({ id: 'newGroup.monthly.help' }),
    dropInFee: intl.formatMessage({ id: 'newGroup.dropIn.help' }),
  }
  return (
    <Section
      title={intl.formatMessage({ id: 'group.overview.fees' })}
      help={intl.formatMessage({ id: 'newGroup.defaults.help' })}
    >
      <Card className="@container">
        <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
          {fees.map((fee) => (
            <FeeField
              key={fee}
              fee={fee}
              value={draft[fee]}
              help={help[fee]}
              disabled={disabled}
              onCommit={(value) => {
                onChange({ ...draft, [fee]: value })
              }}
            />
          ))}
        </div>
      </Card>
    </Section>
  )
}

export function LookStep({
  draft,
  onChange,
  disabled,
  shownName,
}: StepProps & { shownName: string }) {
  const intl = useIntl()
  const [kind, setKind] = useState<AvatarKind>('icon')

  return (
    <Section
      title={intl.formatMessage({ id: 'newGroup.look' })}
      help={intl.formatMessage({ id: 'newGroup.look.help' })}
    >
      <Card className="flex flex-col gap-5">
        <ShortNameField
          value={draft.shortName}
          disabled={disabled}
          onCommit={(shortName) => {
            onChange({ ...draft, shortName: shortName ?? undefined })
          }}
        />
        <AvatarChoice
          kind={kind}
          onKindChange={setKind}
          image={
            <PictureField
              name={shownName}
              icon={draft.icon}
              colour={draft.colour}
              value={draft.picture}
              disabled={disabled}
              onChange={(picture) => {
                /* A picture replaces the icon: the group is one or the other. */
                onChange({ ...draft, picture, ...(picture === undefined ? {} : { icon: null }) })
              }}
            />
          }
          icon={
            <IconPicker
              name={shownName}
              legend="hidden"
              value={draft.picture === undefined ? draft.icon : undefined}
              disabled={disabled}
              onChange={(icon) => {
                onChange({ ...draft, icon, picture: undefined })
              }}
            />
          }
        />
        <GroupColourPicker
          value={draft.colour}
          disabled={disabled}
          onChange={(colour) => {
            onChange({ ...draft, colour })
          }}
        />
      </Card>
    </Section>
  )
}

export function AccessStep({ draft, onChange, disabled }: StepProps) {
  const intl = useIntl()
  const invite = draft.invite
  return (
    <div className="flex flex-col gap-6">
      <Section title={intl.formatMessage({ id: 'settings.entry.title' })}>
        <EntryPolicyFields
          value={draft.entryPolicy}
          disabled={disabled}
          onChange={(entryPolicy) => {
            onChange({ ...draft, entryPolicy })
          }}
        />
      </Section>
      <Section
        title={intl.formatMessage({ id: 'settings.invites.title' })}
        help={intl.formatMessage({ id: 'settings.invites.description' })}
      >
        <Card className="flex flex-col gap-3">
          <Switch
            label={intl.formatMessage({ id: 'newGroup.invite' })}
            help={intl.formatMessage({ id: 'newGroup.invite.help' })}
            checked={invite !== undefined}
            disabled={disabled}
            onCheckedChange={(on) => {
              onChange({ ...draft, invite: on ? 'phone' : undefined })
            }}
          />
          {invite === undefined ? null : (
            <fieldset className="flex flex-col gap-2" disabled={disabled}>
              <legend className="mb-2 text-sm font-semibold">
                <FormattedMessage id="newGroup.invite.requires" />
              </legend>
              <div className="flex flex-wrap gap-2">
                {InviteRequirement.options.map((requires) => (
                  <Chip
                    key={requires}
                    active={invite === requires}
                    data-testid={`new-invite-${requires}`}
                    onClick={() => {
                      onChange({ ...draft, invite: requires })
                    }}
                  >
                    <FormattedMessage id={`settings.invites.requires.${requires}`} />
                  </Chip>
                ))}
              </div>
            </fieldset>
          )}
        </Card>
      </Section>
    </div>
  )
}
