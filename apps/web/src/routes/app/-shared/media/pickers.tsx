import { MatchMinute, type PlayerId } from '@repo/domain'
import { Search } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Chip } from '@/components/ui/chip'
import { control, FieldHelp } from '@/components/ui/field'
import { NumberField } from '@/components/ui/number-field'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { type LineChoice } from './scope'

/** Past this many people the chips get a search box above them. */
const searchFrom = 12

/** The lines of play a photo or video shows: chips that wrap, each one a toggle. */
export function LinePicker({
  lines,
  chosen,
  onChange,
}: {
  lines: readonly LineChoice[]
  chosen: readonly string[]
  onChange: (chosen: string[]) => void
}) {
  const intl = useIntl()
  /* Names the group by the legend's words alone, not the "?" inside it. */
  const legendId = useId()
  return (
    <fieldset aria-labelledby={legendId} className="flex flex-col gap-2">
      <legend className="flex items-center gap-1 text-sm font-semibold">
        <span id={legendId}>
          <FormattedMessage id="media.field.lines" />
        </span>
        <FieldHelp
          label={intl.formatMessage({ id: 'media.field.lines' })}
          help={intl.formatMessage({ id: 'media.field.lines.hint' })}
        />
      </legend>
      <div className="flex flex-wrap gap-1.5" data-testid="media-lines">
        {lines.map((line) => {
          const on = chosen.includes(line.id)
          return (
            <Chip
              key={line.id}
              active={on}
              className="max-w-full"
              onClick={() => {
                onChange(on ? chosen.filter((row) => row !== line.id) : [...chosen, line.id])
              }}
            >
              <span className="truncate">
                {line.minute === undefined ? null : (
                  <>
                    {line.minute}
                    {dot}
                  </>
                )}
                {line.label}
              </span>
            </Chip>
          )
        })}
      </div>
    </fieldset>
  )
}

/** The minute of the match the media is from, when someone knows it. Never read from the file. */
export function MinuteField({
  value,
  onChange,
}: {
  value: MatchMinute | undefined
  onChange: (minute: MatchMinute | undefined) => void
}) {
  const intl = useIntl()
  return (
    <NumberField
      label={intl.formatMessage({ id: 'media.field.minute' })}
      help={intl.formatMessage({ id: 'media.field.minute.hint' })}
      value={value}
      onValueChange={(next) => {
        onChange(next === null ? undefined : MatchMinute.parse(next))
      }}
      min={1}
      max={240}
      start={1}
      decreaseLabel={intl.formatMessage({ id: 'media.field.minute.less' })}
      increaseLabel={intl.formatMessage({ id: 'media.field.minute.more' })}
      data-testid="media-minute"
    />
  )
}

/** Who is in a photo or video: everyone who may be named, as toggles, with a search for a long list. */
export function PeoplePicker({
  people,
  nameOf,
  chosen,
  onChange,
}: {
  people: readonly PlayerId[]
  nameOf: (id: PlayerId) => string
  chosen: readonly PlayerId[]
  onChange: (chosen: PlayerId[]) => void
}) {
  const intl = useIntl()
  const id = useId()
  const [query, setQuery] = useState('')
  const needle = query.trim().toLocaleLowerCase()
  /* The ones named come first, so a long list never hides a choice made. */
  const sorted = [...people].sort(
    (a, b) =>
      Number(chosen.includes(b)) - Number(chosen.includes(a)) || nameOf(a).localeCompare(nameOf(b)),
  )
  const shown =
    needle === ''
      ? sorted
      : sorted.filter(
          (person) =>
            chosen.includes(person) || nameOf(person).toLocaleLowerCase().includes(needle),
        )
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-semibold">
        <FormattedMessage id="media.field.people" />
      </legend>
      {people.length > searchFrom ? (
        <label className="relative block">
          <span className="sr-only">
            <FormattedMessage id="media.field.people.search" />
          </span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
          />
          <input
            id={id}
            type="search"
            value={query}
            placeholder={intl.formatMessage({ id: 'media.field.people.search' })}
            onChange={(event) => {
              setQuery(event.target.value)
            }}
            className={cn(control, 'min-h-11 pl-9')}
          />
        </label>
      ) : null}
      {people.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="media.field.people.none" />
        </p>
      ) : (
        <div
          className="scroll-thin flex max-h-56 flex-wrap gap-1.5 overflow-y-auto"
          data-testid="media-people"
        >
          {shown.map((person) => {
            const on = chosen.includes(person)
            return (
              <Chip
                key={person}
                active={on}
                onClick={() => {
                  onChange(on ? chosen.filter((row) => row !== person) : [...chosen, person])
                }}
              >
                {nameOf(person)}
              </Chip>
            )
          })}
        </div>
      )}
    </fieldset>
  )
}
