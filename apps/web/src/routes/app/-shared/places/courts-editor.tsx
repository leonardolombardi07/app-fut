import {
  Court,
  Surface,
  formatTeamSize,
  maxCourts,
  type GameFormat,
  type Venue,
} from '@repo/domain'
import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { Stepper } from '@/components/ui/stepper'
import { cn } from '@/lib/cn'
import { newCourtId, removeCourt, setCourt } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { courtFacts } from './court-facts'

/*
 * A venue's courts as one compact list: each row a court with its facts
 * (format, team size, surface, roof), opened in place to change them, and
 * "Adicionar campo" at the end. The format and the team size are facts of a
 * court, never of the venue (architecture.md section 21). The same list serves
 * a venue being put in (a draft, sent once with it) and a venue that exists
 * (each change sent at once, like every live management edit).
 */

const formats: readonly GameFormat[] = ['society', 'futsal', 'campo']
type Roof = 'covered' | 'open' | 'unknown'
type SurfaceChoice = Surface | 'unknown'

/** The courts of a venue still being written, never empty. */
export type DraftCourts = readonly [Court, ...Court[]]

export type CourtsSource =
  | {
      kind: 'draft'
      value: DraftCourts
      onChange: (courts: DraftCourts) => void
      /** A court with no name says so once the form was sent. */
      showError: boolean
    }
  | {
      kind: 'live'
      venue: Venue
      /** Whether the viewer may change the venue (`mayEditVenue`); else the list only reads. */
      editable: boolean
    }

/** A court to start from: the next number, the last court's format at its usual size. */
export function nextCourt(name: string, last: Court | undefined): Court {
  const format = last?.format ?? 'society'
  return { id: newCourtId(), name, format, playersPerTeam: formatTeamSize[format] }
}

export function CourtsEditor({
  source,
  label,
  hideLabel = false,
  testId = 'courts-editor',
}: {
  source: CourtsSource
  /** Names the list. */
  label: string
  /** The list sits under a heading that already says it. */
  hideLabel?: boolean
  testId?: string
}) {
  const intl = useIntl()
  const labelId = useId()
  const courts: readonly Court[] = source.kind === 'draft' ? source.value : source.venue.courts
  const editable = source.kind === 'draft' || source.editable
  /* A draft venue opens on its only court: it is the one being written. */
  const [opened, setOpened] = useState<Court['id'] | undefined>(
    source.kind === 'draft' && courts.length === 1 ? courts[0]?.id : undefined,
  )
  const [adding, setAdding] = useState(false)

  function change(court: Court): void {
    if (source.kind === 'draft') {
      const [first, ...rest] = source.value.map((row) => (row.id === court.id ? court : row))
      if (first !== undefined) source.onChange([first, ...rest])
      return
    }
    void setCourt({ venueId: source.venue.id, court })
  }

  function remove(court: Court): void {
    if (source.kind === 'draft') {
      const [first, ...rest] = source.value.filter((row) => row.id !== court.id)
      if (first !== undefined) source.onChange([first, ...rest])
      return
    }
    void removeCourt({ venueId: source.venue.id, courtId: court.id })
  }

  function add(): void {
    const court = nextCourt(
      intl.formatMessage({ id: 'venue.court.defaultName' }, { number: courts.length + 1 }),
      courts.at(-1),
    )
    if (source.kind === 'draft') {
      source.onChange([...source.value, court])
      setOpened(court.id)
      return
    }
    setAdding(true)
    void setCourt({ venueId: source.venue.id, court }).then((applied) => {
      setAdding(false)
      if (applied) setOpened(court.id)
    })
  }

  return (
    <div className="@container flex flex-col gap-2" data-testid={testId}>
      <span id={labelId} className={hideLabel ? 'sr-only' : 'text-sm font-semibold'}>
        {label}
      </span>
      <ul aria-labelledby={labelId} className="flex flex-col gap-2">
        {courts.map((court) => {
          const open = editable && opened === court.id
          const facts = courtFacts(intl, court).join(dot)
          const error =
            source.kind === 'draft' && source.showError && court.name.trim() === ''
              ? intl.formatMessage({ id: 'venue.new.required' })
              : undefined
          return (
            <li
              key={court.id}
              className={cn(
                'flex flex-col rounded-xl border',
                open ? 'border-action' : error === undefined ? 'border-border' : 'border-danger',
              )}
              data-testid={`${testId}-court`}
            >
              <div className="flex min-h-14 items-center gap-1 pr-1">
                {editable ? (
                  <button
                    type="button"
                    aria-expanded={open}
                    className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl py-2 pl-3 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
                    data-testid={`${testId}-open`}
                    onClick={() => {
                      setOpened(open ? undefined : court.id)
                    }}
                  >
                    <CourtLine name={court.name} facts={facts} />
                    <ChevronDown
                      aria-hidden="true"
                      className={cn(
                        'size-5 shrink-0 text-text-muted transition-transform',
                        open && 'rotate-180',
                      )}
                    />
                  </button>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-2 py-2 pl-3">
                    <CourtLine name={court.name} facts={facts} />
                  </div>
                )}
                {editable && courts.length > 1 ? (
                  <IconButton
                    label={intl.formatMessage(
                      { id: 'places.court.removeNamed' },
                      { court: court.name },
                    )}
                    data-testid={`${testId}-remove`}
                    onClick={() => {
                      if (open) setOpened(undefined)
                      remove(court)
                    }}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </IconButton>
                ) : null}
              </div>
              {open ? (
                <div className="border-t border-border px-3 pt-3 pb-4">
                  <CourtFields
                    court={court}
                    live={source.kind === 'live'}
                    error={error}
                    onChange={change}
                  />
                </div>
              ) : error === undefined ? null : (
                <p className="px-3 pb-2 text-sm text-danger">{error}</p>
              )}
            </li>
          )
        })}
      </ul>
      {editable && courts.length < maxCourts ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          pending={adding}
          data-testid={`${testId}-add`}
          onClick={add}
        >
          <Plus aria-hidden="true" className="size-4" />
          <FormattedMessage id="venue.court.add" />
        </Button>
      ) : null}
    </div>
  )
}

function CourtLine({ name, facts }: { name: string; facts: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate font-semibold">{name}</span>
      {/* At 360 the facts take a second line rather than lose the roof. */}
      <span className="line-clamp-2 text-sm text-text-muted">{facts}</span>
    </span>
  )
}

/**
 * One court's fields. In a draft the name follows the typing; on a live
 * venue it is sent when the field is left, so each keystroke is not a write.
 */
export function CourtFields({
  court,
  live,
  error,
  onChange,
}: {
  court: Court
  live: boolean
  error: string | undefined
  onChange: (court: Court) => void
}) {
  const intl = useIntl()

  /** Optional facts leave the court when cleared, never as `undefined` values. */
  function without(key: 'surface' | 'covered'): Court {
    const { surface, covered, ...rest } = court
    return {
      ...rest,
      ...(key === 'surface' || surface === undefined ? {} : { surface }),
      ...(key === 'covered' || covered === undefined ? {} : { covered }),
    }
  }

  const roof: Roof = court.covered === undefined ? 'unknown' : court.covered ? 'covered' : 'open'
  const surface: SurfaceChoice = court.surface ?? 'unknown'

  return (
    <div className="flex flex-col gap-4">
      {live ? (
        <TextField
          /* Changed elsewhere (another tab), the field shows it. */
          key={court.name}
          label={intl.formatMessage({ id: 'venue.court.name' })}
          required
          defaultValue={court.name}
          maxLength={40}
          data-testid="court-name"
          onBlur={(event) => {
            const name = Court.shape.name.safeParse(event.target.value)
            if (!name.success) {
              event.target.value = court.name
              return
            }
            if (name.data !== court.name) onChange({ ...court, name: name.data })
          }}
        />
      ) : (
        <TextField
          label={intl.formatMessage({ id: 'venue.court.name' })}
          required
          value={court.name}
          maxLength={40}
          data-testid="court-name"
          onChange={(event) => {
            onChange({ ...court, name: event.target.value })
          }}
          {...(error === undefined ? {} : { error })}
        />
      )}
      <Segmented
        label={intl.formatMessage({ id: 'venue.court.format' })}
        showLabel
        required
        value={court.format}
        onValueChange={(format) => {
          onChange({ ...court, format, playersPerTeam: formatTeamSize[format] })
        }}
        options={formats.map((format) => ({
          value: format,
          label: intl.formatMessage({ id: `format.${format}` }),
        }))}
      />
      <div className="grid grid-cols-1 gap-4 @md:grid-cols-2">
        <Stepper
          label={intl.formatMessage({ id: 'rules.size' })}
          required
          decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
          increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
          min={2}
          max={11}
          value={court.playersPerTeam ?? formatTeamSize[court.format]}
          onValueChange={(playersPerTeam) => {
            onChange({ ...court, playersPerTeam })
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
            onChange(next === 'unknown' ? without('surface') : { ...court, surface: next })
          }}
        />
      </div>
      <Segmented<Roof>
        label={intl.formatMessage({ id: 'venue.court.roof' })}
        showLabel
        value={roof}
        onValueChange={(next) => {
          onChange(
            next === 'unknown' ? without('covered') : { ...court, covered: next === 'covered' },
          )
        }}
        options={[
          { value: 'open', label: intl.formatMessage({ id: 'venue.court.open' }) },
          { value: 'covered', label: intl.formatMessage({ id: 'venue.court.covered' }) },
          { value: 'unknown', label: intl.formatMessage({ id: 'venue.unknown' }) },
        ]}
      />
    </div>
  )
}
