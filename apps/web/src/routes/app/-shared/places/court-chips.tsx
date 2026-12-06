import {
  formatTeamSize,
  mayEditVenue,
  type CourtId,
  type GameFormat,
  type Venue,
} from '@repo/domain'
import { Plus, Star } from 'lucide-react'
import { useId, useMemo, useRef, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { newCourtId, setCourt, useClubs, useGroups, useMembershipsOf, useViewer } from '@/lib/data'

/*
 * The courts of one venue, as chips under its name: a place is a venue (the
 * "local") and a court there (the "campo"), and these chips are always the
 * second of the two. Whoever may edit the venue puts a missing court in right
 * here, without leaving the form.
 */

/** Whether the viewer may change a venue: the domain's rule, which the API checks too. */
export function useMayEditVenue(venue: Pick<Venue, 'id' | 'claim'>): boolean {
  const viewer = useViewer()
  const memberships = useMembershipsOf(viewer.playerId)
  const groups = useGroups()
  const clubs = useClubs()
  return useMemo(() => {
    const runs = new Set(
      memberships.flatMap((membership) =>
        membership.role === 'admin' ? [membership.groupId] : [],
      ),
    )
    return mayEditVenue(
      venue,
      groups.filter((group) => runs.has(group.id)),
      clubs.filter((club) => club.managers.includes(viewer.playerId)),
    )
  }, [venue, memberships, groups, clubs, viewer.playerId])
}

/**
 * One court, or none said yet ("a definir"); or several, none listed meaning
 * every court of the venue ("todos os campos"), as `VenueUse` stores them.
 */
export type CourtSelection =
  | {
      kind: 'one'
      value: CourtId | undefined
      onChange: (courtId: CourtId | undefined) => void
    }
  | {
      kind: 'many'
      value: readonly CourtId[]
      onChange: (courtIds: CourtId[]) => void
      /** A court that stays in use: the day's default. */
      fixed?: CourtId | undefined
    }

export function CourtChips({
  venue,
  selection,
  label,
  testId = 'court-chips',
}: {
  venue: Venue
  selection: CourtSelection
  /** Names the chips. Default "Campo em {venue}" or "Campos em uso em {venue}". */
  label?: string
  testId?: string
}) {
  const intl = useIntl()
  const labelId = useId()
  const mayAdd = useMayEditVenue(venue)
  const [adding, setAdding] = useState(false)
  const shownLabel =
    label ??
    intl.formatMessage(
      { id: selection.kind === 'one' ? 'places.picker.court' : 'places.courts' },
      { venue: venue.name },
    )

  function courtText(court: Venue['courts'][number]): string {
    return court.playersPerTeam === undefined
      ? court.name
      : intl.formatMessage(
          { id: 'places.picker.courtSize' },
          { court: court.name, size: court.playersPerTeam },
        )
  }

  function toggle(courtId: CourtId): void {
    if (selection.kind === 'one') {
      selection.onChange(courtId)
      return
    }
    const { value, fixed } = selection
    if (value.includes(courtId)) {
      if (courtId === fixed) return
      selection.onChange(value.filter((id) => id !== courtId))
      return
    }
    /* From "every court", a tap narrows to that court (and the default, which stays). */
    const next = [...value, courtId, ...(fixed !== undefined && value.length === 0 ? [fixed] : [])]
    selection.onChange(venue.courts.map((court) => court.id).filter((id) => next.includes(id)))
  }

  const anyActive =
    selection.kind === 'one' ? selection.value === undefined : selection.value.length === 0

  return (
    <div className="flex flex-col gap-2" data-testid={testId}>
      <span id={labelId} className="text-sm font-semibold">
        {shownLabel}
      </span>
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-2">
        <Chip
          active={anyActive}
          data-testid={`${testId}-any`}
          onClick={() => {
            if (selection.kind === 'one') selection.onChange(undefined)
            else selection.onChange([])
          }}
        >
          <FormattedMessage
            id={selection.kind === 'one' ? 'places.picker.anyCourt' : 'places.courts.all'}
          />
        </Chip>
        {venue.courts.map((court) => {
          const active =
            selection.kind === 'one'
              ? selection.value === court.id
              : selection.value.includes(court.id)
          const isFixed = selection.kind === 'many' && selection.fixed === court.id
          return (
            <Chip
              key={court.id}
              active={active}
              aria-disabled={(active && isFixed) || undefined}
              data-testid={`${testId}-${court.id}`}
              onClick={() => {
                toggle(court.id)
              }}
            >
              {isFixed ? <Star aria-hidden="true" className="size-4" /> : null}
              {courtText(court)}
              {isFixed ? (
                <span className="sr-only">
                  <FormattedMessage id="places.isDefault" />
                </span>
              ) : null}
            </Chip>
          )
        })}
        {mayAdd ? (
          <Chip
            active={false}
            className="border-dashed"
            data-testid={`${testId}-new`}
            onClick={() => {
              setAdding(true)
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            <FormattedMessage id="places.court.new" />
          </Chip>
        ) : null}
      </div>
      <NewCourtSheet
        open={adding}
        onOpenChange={setAdding}
        venue={venue}
        onCreated={(courtId) => {
          setAdding(false)
          if (selection.kind === 'one') selection.onChange(courtId)
          else if (selection.value.length > 0) selection.onChange([...selection.value, courtId])
        }}
      />
    </div>
  )
}

const formats: readonly GameFormat[] = ['society', 'futsal', 'campo']
/* A new court starts at its format's usual size; it is then the court's own to change. */
const sizeOf = formatTeamSize

/** Drawn only while open or closing: closed, it costs the form nothing. */
export function NewCourtSheet(props: ComponentProps<typeof NewCourtSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <NewCourtSheetContent {...props} />
    </WhileOpen>
  )
}

/** One more court at a venue: its name, what is played there and how many a side. */
function NewCourtSheetContent({
  open,
  onOpenChange,
  venue,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  venue: Venue
  onCreated: (courtId: CourtId) => void
}) {
  const intl = useIntl()
  const formId = useId()
  const nameField = useRef<HTMLInputElement>(null)
  const [last] = venue.courts.slice(-1)
  const [name, setName] = useState(() =>
    intl.formatMessage({ id: 'places.court.new.nameDefault' }, { n: venue.courts.length + 1 }),
  )
  const [format, setFormat] = useState<GameFormat>(last?.format ?? 'society')
  const [size, setSize] = useState<number>()
  const [showError, setShowError] = useState(false)
  const [sending, setSending] = useState(false)
  const trimmed = name.trim()
  const valid = trimmed !== '' && trimmed.length <= 40

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      initialFocus={nameField}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'places.court.new.title' }, { venue: venue.name })}
      testId="new-court-sheet"
      footer={
        <Button
          type="submit"
          form={formId}
          fullWidth
          pending={sending}
          data-testid="new-court-submit"
        >
          <FormattedMessage id="places.court.new.submit" />
        </Button>
      }
    >
      <form
        noValidate
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          /* Opened from inside another form, a submit bubbles up the React tree to it too. */
          event.stopPropagation()
          if (!valid) {
            setShowError(true)
            return
          }
          setSending(true)
          const courtId = newCourtId()
          void setCourt({
            venueId: venue.id,
            court: { id: courtId, name: trimmed, format, playersPerTeam: size ?? sizeOf[format] },
          }).then((applied) => {
            setSending(false)
            if (applied) onCreated(courtId)
          })
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'places.court.new.name' })}
          required
          value={name}
          maxLength={40}
          ref={nameField}
          data-testid="new-court-name"
          onChange={(event) => {
            setName(event.target.value)
          }}
          {...(showError && !valid
            ? { error: intl.formatMessage({ id: 'venue.new.required' }) }
            : {})}
        />
        <Segmented
          label={intl.formatMessage({ id: 'venue.court.format' })}
          showLabel
          required
          value={format}
          onValueChange={(next) => {
            setFormat(next)
            setSize(undefined)
          }}
          options={formats.map((value) => ({
            value,
            label: intl.formatMessage({ id: `format.${value}` }),
          }))}
        />
        <Stepper
          label={intl.formatMessage({ id: 'rules.size' })}
          required
          decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
          increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
          min={2}
          max={11}
          value={size ?? sizeOf[format]}
          onValueChange={setSize}
        />
      </form>
    </Sheet>
  )
}
