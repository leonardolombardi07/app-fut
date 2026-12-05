import { type BoardTeam } from '@repo/domain'
import { ListFilter, Search, X } from 'lucide-react'
import { useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import {
  activeCount,
  lines,
  noFilter,
  scoreBandLabels,
  scoreBands,
  type BoardFilter,
} from '../team-board/board-filter'
import { ToolbarButton, ToolbarPanel } from './toolbar-panel'
import { useTeamName } from '@/lib/team-label'

/** Adds a choice to a list, or takes it out. */
function toggled<Value>(list: readonly Value[], value: Value): Value[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

/**
 * Narrows what the board shows, as Trello filters a board's cards: by name,
 * by line, by score and by team. Live and only for this person: nothing is
 * saved and no edit ever leaves anyone out.
 */
export function FilterPanel({
  filter,
  onChange,
  teams,
  shown,
  total,
}: {
  filter: BoardFilter
  onChange: (filter: BoardFilter) => void
  teams: readonly BoardTeam[]
  /** How many people the board shows now, said as it changes. */
  shown: number
  total: number
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const searchId = useId()
  const count = activeCount(filter)
  const label = intl.formatMessage({ id: 'board.filter' })

  const clear =
    count === 0 ? undefined : (
      <Button
        variant="ghost"
        size="sm"
        data-testid="board-filter-clear"
        onClick={() => {
          onChange(noFilter)
        }}
      >
        <X aria-hidden="true" className="size-4" />
        <FormattedMessage id="board.filter.clear" />
      </Button>
    )

  return (
    <ToolbarPanel
      title={label}
      testId="board-filter"
      footer={clear}
      trigger={
        <ToolbarButton
          label={label}
          testId="board-filter-open"
          icon={<ListFilter aria-hidden="true" className="size-5" />}
          count={count}
          countText={intl.formatMessage({ id: 'board.filter.count' }, { count })}
        />
      }
    >
      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          {intl.formatMessage({ id: 'board.filter.name' })}
        </label>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text-muted"
        />
        <input
          id={searchId}
          type="text"
          role="searchbox"
          enterKeyHint="search"
          autoComplete="off"
          value={filter.query}
          placeholder={intl.formatMessage({ id: 'board.filter.name' })}
          data-testid="board-filter-name"
          className="min-h-12 w-full rounded-full border border-border bg-surface pr-4 pl-10 text-base text-text placeholder:text-text-muted md:min-h-10 md:text-sm"
          onChange={(event) => {
            onChange({ ...filter, query: event.target.value })
          }}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="board.filter.line" />
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {lines.map((line) => (
            <Chip
              key={line}
              active={filter.lines.includes(line)}
              data-testid={`board-filter-line-${line}`}
              onClick={() => {
                onChange({ ...filter, lines: toggled(filter.lines, line) })
              }}
            >
              <FormattedMessage id={`line.${line}`} />
            </Chip>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="board.filter.score" />
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {scoreBands.map((band) => (
            <Chip
              key={band}
              active={filter.scores.includes(band)}
              data-testid={`board-filter-score-${band}`}
              onClick={() => {
                onChange({ ...filter, scores: toggled(filter.scores, band) })
              }}
            >
              <FormattedMessage id={scoreBandLabels[band]} />
            </Chip>
          ))}
        </div>
      </fieldset>

      {teams.length > 1 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-xs font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="board.filter.teams" />
          </legend>
          <div className="flex flex-wrap gap-1.5">
            {teams.map((team) => (
              <Chip
                key={team.id}
                /* Pressed means in sight, as the chip reads. */
                active={!filter.hiddenTeams.includes(team.id)}
                data-testid={`board-filter-team-${team.id}`}
                onClick={() => {
                  onChange({ ...filter, hiddenTeams: toggled(filter.hiddenTeams, team.id) })
                }}
              >
                <TeamBadge
                  colours={team.colours}
                  picture={teamPicture(team)}
                  name={teamName(team)}
                  size="sm"
                  className="rounded-full"
                />
                {teamName(team)}
              </Chip>
            ))}
          </div>
        </fieldset>
      ) : null}

      <p role="status" className="text-sm text-text-muted" data-testid="board-filter-shown">
        <FormattedMessage id="board.filter.shown" values={{ shown, total }} />
      </p>
    </ToolbarPanel>
  )
}
