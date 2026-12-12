import { CopiedPart, displayName, type GroupId, type QueryResult } from '@repo/domain'
import { useDeferredValue, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { TextField } from '@/components/ui/field'
import { useStartFromCandidates } from '@/lib/data'
import { PlayerAvatar } from '../player-avatar'

export type Candidate = QueryResult<'startFromCandidates'>['players'][number]

/** A Player of another group the new one starts from, and what comes with it. */
export type FromOther = {
  candidate: Candidate
  groupName: string
  take: CopiedPart[]
  /** A copy of its picture, as a file of the new Player's own. */
  photo: boolean
}

/** The record, ticked; the group's view of them (ratings, playstyles) only when asked for. */
const record = CopiedPart.options.filter((part) => part !== 'attributes' && part !== 'playstyles')

/** The candidate as an avatar reads it: the server already left out a minor's face. */
function face(candidate: Candidate) {
  return { ...candidate, ageBand: 'withheld' as const }
}

/**
 * Starting a Player from one of another group the organizer also runs
 * (owner's decision 6): a search over those groups only, then ticks of what
 * comes. Never days, money, reviews or ties; the photo as an independent
 * copy. Ratings and playstyles are unticked, and ticking them says who will
 * see them.
 */
export function StartFromOther({
  groupId,
  groupNames,
  rates,
  value,
  onChange,
}: {
  groupId: GroupId
  /** The names of the reader's groups, by id. */
  groupNames: ReadonlyMap<string, string>
  rates: boolean
  value: FromOther | undefined
  onChange: (value: FromOther | undefined) => void
}) {
  const intl = useIntl()
  const [query, setQuery] = useState('')
  const settled = useDeferredValue(query)
  const found = useStartFromCandidates(groupId, settled)
  if (value !== undefined) {
    const { candidate, take } = value
    const name = displayName(candidate)
    const parts = rates ? CopiedPart.options : record
    const sharesView = take.includes('attributes') || take.includes('playstyles')
    return (
      <section className="flex flex-col gap-3" data-testid="person-start-other-picked">
        <div className="flex items-center gap-3">
          <PlayerAvatar player={face(candidate)} size="sm" zoomable={false} />
          <p className="min-w-0 flex-1 font-semibold">
            <FormattedMessage
              id="link.startFrom.picked"
              values={{ name, group: value.groupName }}
            />
          </p>
        </div>
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="text-sm font-semibold">
            <FormattedMessage id="link.startFrom.take" />
          </legend>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:flex-wrap">
            {candidate.photo === undefined ? null : (
              <Chip
                active={value.photo}
                data-testid="person-start-other-take-photo"
                onClick={() => {
                  onChange({ ...value, photo: !value.photo })
                }}
              >
                <FormattedMessage id="link.trait.photo" />
              </Chip>
            )}
            {parts.map((part) => {
              const on = take.includes(part)
              return (
                <Chip
                  key={part}
                  active={on}
                  data-testid={`person-start-other-take-${part}`}
                  onClick={() => {
                    onChange({
                      ...value,
                      take: on ? take.filter((each) => each !== part) : [...take, part],
                    })
                  }}
                >
                  {part === 'attributes' ? (
                    <FormattedMessage id="link.startFrom.ratings" />
                  ) : part === 'playstyles' ? (
                    <FormattedMessage id="link.startFrom.playstyles" />
                  ) : (
                    <FormattedMessage id={`link.trait.${part}`} />
                  )}
                </Chip>
              )
            })}
          </div>
        </fieldset>
        {sharesView ? (
          <p
            role="status"
            className="rounded-xl border border-warning px-3 py-2 text-sm"
            data-testid="person-start-other-warning"
          >
            <FormattedMessage
              id="link.startFrom.ratings.warning"
              values={{ group: value.groupName, name }}
            />
          </p>
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          data-testid="person-start-other-clear"
          onClick={() => {
            onChange(undefined)
          }}
        >
          <FormattedMessage id="link.startFrom.clear" />
        </Button>
      </section>
    )
  }
  const searched = settled.trim().length >= 2
  return (
    <section className="flex flex-col gap-2" data-testid="person-start-other">
      <TextField
        type="search"
        label={intl.formatMessage({ id: 'link.startFrom.search' })}
        help={intl.formatMessage({ id: 'link.startFrom.help' })}
        placeholder={intl.formatMessage({ id: 'link.startFrom.placeholder' })}
        value={query}
        autoComplete="off"
        enterKeyHint="search"
        data-testid="person-start-other-search"
        onChange={(event) => {
          setQuery(event.target.value)
        }}
      />
      {!searched || found === undefined ? null : found.length === 0 ? (
        <p role="status" className="text-sm text-text-muted" data-testid="person-start-other-empty">
          <FormattedMessage id="link.startFrom.empty" />
        </p>
      ) : (
        <ul className="flex flex-col">
          {found.map((candidate) => {
            const groupName = groupNames.get(candidate.groupId) ?? ''
            return (
              <li key={candidate.playerId}>
                <button
                  type="button"
                  data-testid={`person-start-other-${candidate.playerId}`}
                  className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
                  onClick={() => {
                    onChange({
                      candidate,
                      groupName,
                      take: [...record],
                      photo: candidate.photo !== undefined,
                    })
                  }}
                >
                  <PlayerAvatar player={face(candidate)} size="sm" zoomable={false} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{displayName(candidate)}</span>
                    <span className="block truncate text-sm text-text-muted">
                      <FormattedMessage id="link.startFrom.in" values={{ group: groupName }} />
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
