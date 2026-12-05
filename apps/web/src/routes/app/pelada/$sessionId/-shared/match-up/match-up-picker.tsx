import {
  participantsOf,
  sideStart,
  squadOf,
  type BoardTeam,
  type Bonds,
  type PlayerId,
  type TeamId,
  type TeamSheet,
} from '@repo/domain'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { levelOf } from '../../../../-shared/team-board/board-state'
import { LineupEditor } from '../../../../-shared/lineup-editor/lineup-editor'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { type MatchUp } from './use-match-up'
import { sideName, type TeamNamer, useTeamName } from '@/lib/team-label'

function optionLabel(
  intl: IntlShape,
  matchUp: MatchUp,
  option: MatchUp['options'][number],
): string {
  const { choice } = option
  if (choice.kind !== 'plan') return intl.formatMessage({ id: `next.${choice.kind}` })
  const { plan } = choice
  if (plan.kind === 'repeat') {
    return intl.formatMessage({ id: 'next.repeat' }, { number: option.number ?? 1 })
  }
  if (plan.kind !== 'stays') return intl.formatMessage({ id: `next.${plan.kind}` })
  const { last } = matchUp
  const home = last && sideStart(last.match, last.events, 'home')
  const away = last && sideStart(last.match, last.events, 'away')
  const team = home?.id === plan.teamId ? home : away
  return intl.formatMessage({ id: 'next.stays' }, { team: sideName(intl, team) })
}

function SidePreview({
  team,
  squad,
  entering,
}: {
  team: TeamSheet
  squad: Squad
  entering: ReadonlySet<PlayerId>
}) {
  const teamName = useTeamName()
  const format = useFormat()
  const members = squadOf(team.lineup)
  const level = levelOf(team.lineup, squad)
  return (
    <div className="min-w-0 rounded-2xl border-2 border-border p-2">
      <p className="flex items-center gap-1.5">
        <TeamBadge
          colours={team.colours}
          picture={teamPicture(team)}
          name={teamName(team)}
          size="sm"
        />
        <span className="min-w-0 flex-1 truncate font-display text-xl leading-none uppercase">
          {teamName(team)}
        </span>
        {level.average === null ? null : (
          <span className="font-display text-xl leading-none">{format.average(level.average)}</span>
        )}
      </p>
      {members.length === 0 ? (
        <p className="mt-2 text-sm text-text-muted">
          <FormattedMessage id="next.noLineup" />
        </p>
      ) : (
        <ul className="mt-2 text-sm">
          {members.map((id) => (
            <li
              key={id}
              className={cn('flex justify-between gap-1', entering.has(id) && 'font-semibold')}
            >
              <span className="truncate">{nameOf(squad, id)}</span>
              {entering.has(id) ? (
                <span className="shrink-0 text-positive">
                  <FormattedMessage id="next.enters" />
                </span>
              ) : team.lineup.bench.includes(id) ? (
                <span className="shrink-0 text-text-muted">
                  <FormattedMessage id="next.bench" />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** A team in a picker: its badge, then its name, which the search finds. */
function teamOption(teamName: TeamNamer, team: BoardTeam): ComboboxOption<TeamId> {
  return {
    value: team.id,
    label: teamName(team),
    media: (
      <TeamBadge
        colours={team.colours}
        picture={teamPicture(team)}
        name={teamName(team)}
        size="sm"
      />
    ),
  }
}

/**
 * The next match from the last one: the usual rules as one tap each, then a
 * preview of exactly who enters and who leaves, editable by hand.
 */
export function MatchUpPicker({
  matchUp,
  squad,
  bonds,
  layout,
  preview = true,
}: {
  matchUp: MatchUp
  squad: Squad
  bonds: Bonds
  /** `chips` on court, one tap; `select` in a form. */
  layout: 'chips' | 'select'
  /** Off where both squads are already listed right beside it, as where a score is entered. */
  preview?: boolean
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const [adjusting, setAdjusting] = useState(false)
  const { options, selected, pair, picks, last } = matchUp
  const bare = selected?.choice.kind === 'bare'

  const { entering, leaving } = useMemo(() => {
    const none = { entering: new Set<PlayerId>(), leaving: [] as PlayerId[] }
    if (!last || bare) return none
    const played = participantsOf(last.match, last.events)
    const before = new Set([...played.home, ...played.away])
    if (before.size === 0) return none
    const next = new Set([...squadOf(pair.home.lineup), ...squadOf(pair.away.lineup)])
    return {
      entering: new Set([...next].filter((id) => !before.has(id))),
      leaving: [...before].filter((id) => !next.has(id)),
    }
  }, [last, bare, pair.home, pair.away])

  /* Repeating an older match is rarer: it stays in a list. */
  const main = options.filter((option) => option.number === undefined)
  const older = options.filter((option) => option.number !== undefined)

  return (
    <div className="flex flex-col gap-3" data-testid="match-up">
      {layout === 'select' ? (
        <Combobox
          label={intl.formatMessage({ id: 'next.lineup' })}
          value={selected?.key}
          data-testid="match-up-select"
          options={options.map((option) => ({
            value: option.key,
            label: optionLabel(intl, matchUp, option),
          }))}
          onValueChange={(key) => {
            matchUp.choose(key)
          }}
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {main.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={option.key === selected?.key}
                data-testid={`next-${option.key.split(':')[0] ?? ''}`}
                onClick={() => {
                  matchUp.choose(option.key)
                  setAdjusting(false)
                }}
                className={cn(
                  'min-h-12 rounded-full border-2 px-4 text-sm font-semibold',
                  option.key === selected?.key
                    ? 'border-action bg-action text-on-action'
                    : 'border-border',
                )}
              >
                {optionLabel(intl, matchUp, option)}
              </button>
            ))}
          </div>
          {older.length === 0 ? null : (
            <Combobox
              label={intl.formatMessage({ id: 'next.repeat.label' })}
              value={selected?.number === undefined ? undefined : selected.key}
              placeholder={intl.formatMessage({ id: 'next.repeat.none' })}
              data-testid="next-repeat"
              options={older.map((option) => ({
                value: option.key,
                label: optionLabel(intl, matchUp, option),
              }))}
              onValueChange={(key) => {
                matchUp.choose(key)
              }}
            />
          )}
        </>
      )}

      {/* In a form even two teams are shown, badges first: which is which is the point of it. */}
      {selected?.choice.kind === 'teams' && matchUp.teams.length > (layout === 'select' ? 1 : 2) ? (
        <div className="grid grid-cols-2 gap-2">
          <Combobox
            label={intl.formatMessage({ id: 'play.home' })}
            required
            value={picks.home?.id}
            data-testid="pick-home"
            options={matchUp.teams.map((team) => teamOption(teamName, team))}
            onValueChange={(home) => {
              const away = picks.away?.id
              matchUp.pickTeams(away === undefined || away === home ? { home } : { home, away })
            }}
          />
          <Combobox
            label={intl.formatMessage({ id: 'play.away' })}
            required
            value={picks.away?.id}
            data-testid="pick-away"
            options={matchUp.teams
              .filter((team) => team.id !== picks.home?.id)
              .map((team) => teamOption(teamName, team))}
            onValueChange={(away) => {
              const home = picks.home?.id
              if (home !== undefined) matchUp.pickTeams({ home, away })
            }}
          />
        </div>
      ) : null}

      {layout === 'select' && bare ? null : (
        <>
          {adjusting && !bare ? (
            <LineupEditor
              teams={[pair.home, pair.away]}
              squad={squad}
              bonds={bonds}
              onEdit={(edit) => {
                matchUp.adjust(edit.teams)
              }}
            />
          ) : preview ? (
            <div className="grid grid-cols-2 gap-2">
              <SidePreview team={pair.home} squad={squad} entering={entering} />
              <SidePreview team={pair.away} squad={squad} entering={entering} />
            </div>
          ) : null}
          {leaving.length === 0 ? null : (
            <p className="text-sm text-text-muted" data-testid="next-leaving">
              <FormattedMessage
                id="next.leaving"
                values={{
                  names: intl.formatList(
                    leaving.map((id) => nameOf(squad, id)),
                    { type: 'conjunction' },
                  ),
                }}
              />
            </p>
          )}
          {bare ? null : (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={adjusting}
              data-testid="next-adjust"
              onClick={() => {
                setAdjusting(!adjusting)
              }}
            >
              <FormattedMessage id={adjusting ? 'next.adjust.done' : 'next.adjust'} />
            </Button>
          )}
        </>
      )}
    </div>
  )
}
