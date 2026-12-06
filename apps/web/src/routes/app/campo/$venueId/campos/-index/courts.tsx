import { Court, Surface, formatTeamSize, type GameFormat, type Venue } from '@repo/domain'
import { Plus } from 'lucide-react'
import { useState, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { newCourtId, removeCourt, setCourt } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { Section } from '../../../../-shared/screen'

const formats: readonly GameFormat[] = ['society', 'futsal', 'campo']
/* A new court starts at its format's usual size; it is then the court's own to change. */
const sizeOf = formatTeamSize
type Roof = 'covered' | 'open' | 'unknown'
type SurfaceChoice = Surface | 'unknown'

type Editing = { kind: 'closed' } | { kind: 'new' } | { kind: 'court'; court: Court }

/** The venue's courts. Each row opens it for those who may edit; anyone can read them. */
export function Courts({ venue, editable }: { venue: Venue; editable: boolean }) {
  const intl = useIntl()
  const [editing, setEditing] = useState<Editing>({ kind: 'closed' })
  /* Read back from the venue, so an edit from another tab shows in the open sheet. */
  const open =
    editing.kind === 'court'
      ? venue.courts.find((court) => court.id === editing.court.id)
      : undefined

  return (
    <Section
      title={intl.formatMessage({ id: 'venue.courts' })}
      action={
        editable ? (
          <Button
            variant="ghost"
            size="sm"
            data-testid="court-add"
            onClick={() => {
              setEditing({ kind: 'new' })
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            <FormattedMessage id="venue.court.add" />
          </Button>
        ) : null
      }
    >
      <Card className="py-1">
        <ul className="divide-y divide-border" data-testid="venue-courts">
          {venue.courts.map((court) => {
            const body = <CourtLine court={court} />
            return (
              <li key={court.id}>
                {editable ? (
                  <button
                    type="button"
                    className="-mx-2 flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-muted"
                    data-testid="court-edit"
                    onClick={() => {
                      setEditing({ kind: 'court', court })
                    }}
                  >
                    {body}
                  </button>
                ) : (
                  <div className="flex min-h-14 items-center gap-3 py-2">{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      </Card>
      {editing.kind === 'closed' || (editing.kind === 'court' && open === undefined) ? null : (
        <CourtSheet
          key={open?.id ?? 'new'}
          venue={venue}
          court={open}
          onClose={() => {
            setEditing({ kind: 'closed' })
          }}
        />
      )}
    </Section>
  )
}

function CourtLine({ court }: { court: Court }) {
  const intl = useIntl()
  const facts = [
    intl.formatMessage({ id: `format.${court.format}` }),
    ...(court.playersPerTeam === undefined
      ? []
      : [intl.formatMessage({ id: 'venue.court.size' }, { size: court.playersPerTeam })]),
    ...(court.surface === undefined
      ? []
      : [intl.formatMessage({ id: `venue.surface.${court.surface}` })]),
  ]
  return (
    <>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{court.name}</p>
        <p className="truncate text-sm text-text-muted">{facts.join(dot)}</p>
      </div>
      {court.covered === true ? (
        <Badge tone="neutral">
          <FormattedMessage id="venue.court.covered" />
        </Badge>
      ) : null}
    </>
  )
}

type Draft = Omit<Court, 'id'>

/** A court's fields. Live for a court that exists; a new one is sent once, as a form. */
function CourtSheet({
  venue,
  court,
  onClose,
}: {
  venue: Venue
  court: Court | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  const formId = useId()
  const [draft, setDraft] = useState<Draft>({
    name: intl.formatMessage(
      { id: 'venue.court.defaultName' },
      { number: venue.courts.length + 1 },
    ),
    format: 'society',
    playersPerTeam: sizeOf.society,
  })
  const [sending, setSending] = useState(false)
  const value: Draft = court ?? draft

  function change(next: Draft): void {
    if (court === undefined) setDraft(next)
    else void setCourt({ venueId: venue.id, court: { ...next, id: court.id } })
  }

  /** Optional fields leave the court when cleared, never as `undefined` values. */
  function without(key: 'surface' | 'covered'): Draft {
    const { surface, covered, ...rest } = value
    return {
      ...rest,
      ...(key === 'surface' || surface === undefined ? {} : { surface }),
      ...(key === 'covered' || covered === undefined ? {} : { covered }),
    }
  }

  const roof: Roof = value.covered === undefined ? 'unknown' : value.covered ? 'covered' : 'open'
  const surface: SurfaceChoice = value.surface ?? 'unknown'

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={intl.formatMessage({ id: court ? 'venue.court.edit' : 'venue.court.add' })}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          {court !== undefined && venue.courts.length > 1 ? (
            <Button
              type="button"
              variant="danger"
              data-testid="court-remove"
              onClick={() => {
                void removeCourt({ venueId: venue.id, courtId: court.id }).then((applied) => {
                  if (applied) onClose()
                })
              }}
            >
              <FormattedMessage id="venue.court.remove" />
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" form={formId} disabled={sending} data-testid="court-submit">
            <FormattedMessage id={court ? 'group.slot.done' : 'venue.court.addSubmit'} />
          </Button>
        </div>
      }
    >
      <form
        noValidate
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (court !== undefined) {
            onClose()
            return
          }
          const parsed = Court.safeParse({ ...draft, id: newCourtId() })
          if (!parsed.success) return
          setSending(true)
          void setCourt({ venueId: venue.id, court: parsed.data }).then((applied) => {
            setSending(false)
            if (applied) onClose()
          })
        }}
      >
        <TextField
          /* A new court's field follows the typing, so Enter sends what is in the box. */
          key={court ? value.name : 'new'}
          label={intl.formatMessage({ id: 'venue.court.name' })}
          required
          defaultValue={value.name}
          maxLength={40}
          data-testid="court-name"
          onChange={(event) => {
            const name = Court.shape.name.safeParse(event.target.value)
            if (court === undefined && name.success) setDraft({ ...draft, name: name.data })
          }}
          onBlur={(event) => {
            const name = Court.shape.name.safeParse(event.target.value)
            if (!name.success) {
              event.target.value = value.name
              return
            }
            if (name.data !== value.name) change({ ...value, name: name.data })
          }}
        />
        <Segmented
          label={intl.formatMessage({ id: 'venue.court.format' })}
          showLabel
          required
          value={value.format}
          onValueChange={(format) => {
            change({ ...value, format, playersPerTeam: sizeOf[format] })
          }}
          options={formats.map((format) => ({
            value: format,
            label: intl.formatMessage({ id: `format.${format}` }),
          }))}
        />
        <Stepper
          label={intl.formatMessage({ id: 'rules.size' })}
          required
          decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
          increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
          min={2}
          max={11}
          value={value.playersPerTeam ?? sizeOf[value.format]}
          onValueChange={(playersPerTeam) => {
            change({ ...value, playersPerTeam })
          }}
        />
        <Combobox<SurfaceChoice>
          label={intl.formatMessage({ id: 'venue.court.surface' })}
          value={surface}
          options={[
            { value: 'unknown', label: intl.formatMessage({ id: 'venue.unknown' }) },
            ...Surface.options.map((option) => ({
              value: option,
              label: intl.formatMessage({ id: `venue.surface.${option}` }),
            })),
          ]}
          onValueChange={(next) => {
            change(next === 'unknown' ? without('surface') : { ...value, surface: next })
          }}
        />
        <Segmented<Roof>
          label={intl.formatMessage({ id: 'venue.court.roof' })}
          showLabel
          value={roof}
          onValueChange={(next) => {
            change(
              next === 'unknown' ? without('covered') : { ...value, covered: next === 'covered' },
            )
          }}
          options={[
            { value: 'open', label: intl.formatMessage({ id: 'venue.court.open' }) },
            { value: 'covered', label: intl.formatMessage({ id: 'venue.court.covered' }) },
            { value: 'unknown', label: intl.formatMessage({ id: 'venue.unknown' }) },
          ]}
        />
      </form>
    </Sheet>
  )
}
