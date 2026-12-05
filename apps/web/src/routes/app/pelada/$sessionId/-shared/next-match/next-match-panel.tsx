import {
  isReinforcement,
  squadOf,
  type Bonds,
  type PlayerId,
  type PreviewSide,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import { ChevronDown, Ellipsis, Plus, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { type TeamNamer, useTeamName } from '@/lib/team-label'
import { LineupEditor } from '../../../../-shared/lineup-editor/lineup-editor'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { levelOf } from '../../../../-shared/team-board/board-state'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { type MatchUp } from '../match-up/use-match-up'
import { FillPlace, type FillTarget } from './fill-place'
import { optionLabel } from './option-label'

function teamOption(teamName: TeamNamer, team: TeamSheet): ComboboxOption<TeamSheet['id']> {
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

/** One side of the next match: its shirt, then a row per player and per empty place. */
/** The side nobody knows before the whistle: whoever wins the match being played. */
function WinnerColumn({ side, of }: { side: Side; of: readonly [TeamSheet, TeamSheet] }) {
  const teamName = useTeamName()
  return (
    <div
      className="flex min-w-0 flex-col gap-2 rounded-2xl border-2 border-dashed border-border p-3"
      data-testid={`next-side-${side}`}
    >
      <p className="font-display text-xl leading-none uppercase">
        <FormattedMessage id="nextMatch.winner" />
      </p>
      <p className="flex flex-wrap items-center gap-1.5 text-sm text-text-muted">
        {of.map((team) => (
          <TeamBadge
            key={team.id}
            colours={team.colours}
            picture={teamPicture(team)}
            name={teamName(team)}
            size="sm"
          />
        ))}
        <FormattedMessage
          id="nextMatch.winner.of"
          values={{ home: teamName(of[0]), away: teamName(of[1]) }}
        />
      </p>
    </div>
  )
}

function SideColumn({
  side,
  team,
  open,
  squad,
  entering,
  canChange,
  onAsk,
}: {
  side: Side
  team: TeamSheet
  /** How many of its empty places wait for whoever loses the match being played. */
  open: number
  squad: Squad
  /** Who did not play the last match. */
  entering: ReadonlySet<PlayerId>
  /** The team itself can be changed: it is the one coming in. */
  canChange: boolean
  /** Absent: read-only. */
  onAsk: ((target: FillTarget) => void) | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const members = squadOf(team.lineup)
  const level = levelOf(team.lineup, squad)
  const empty = team.lineup.slots.filter((id) => id === null).length
  const name = teamName(team)
  const header = (
    <>
      <TeamBadge colours={team.colours} picture={teamPicture(team)} name={name} size="sm" />
      <span className="min-w-0 flex-1 truncate font-display text-xl leading-none uppercase">
        {name}
      </span>
      {level.average === null ? null : (
        <span className="font-display text-xl leading-none">
          <span className="sr-only">
            <FormattedMessage id="nextMatch.side.level" values={{ level: '' }} />
          </span>
          {format.average(level.average)}
        </span>
      )}
    </>
  )
  return (
    <div
      className="flex min-w-0 flex-col rounded-2xl border-2 border-border p-1.5"
      data-testid={`next-side-${side}`}
    >
      {canChange && onAsk ? (
        <button
          type="button"
          data-testid={`next-side-${side}-change`}
          onClick={() => {
            onAsk({ kind: 'team', side })
          }}
          className="flex min-h-11 items-center gap-1.5 rounded-xl px-1 text-left hover:bg-surface-muted"
        >
          {header}
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
          <span className="sr-only">
            <FormattedMessage id="nextMatch.side.change" />
          </span>
        </button>
      ) : (
        <p className="flex min-h-11 items-center gap-1.5 px-1">{header}</p>
      )}
      {members.length === 0 && empty === 0 ? null : (
        <ul className="flex flex-col">
          {members.map((id) => {
            const player = squad.byId.get(id)
            const body = (
              <>
                {player ? <PlayerAvatar player={player.player} size="sm" zoomable={false} /> : null}
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {nameOf(squad, id)}
                </span>
                {isReinforcement(team, id) ? (
                  <span
                    className="shrink-0 rounded-full border border-border px-1.5 text-xs text-text-muted"
                    data-testid={`next-lent-${id}`}
                  >
                    <span aria-hidden="true">
                      <FormattedMessage id="nextMatch.reinforcement.short" />
                    </span>
                    <span className="sr-only">
                      <FormattedMessage id="nextMatch.reinforcement" />
                    </span>
                  </span>
                ) : entering.has(id) ? (
                  <span className="shrink-0 text-xs text-positive">
                    <FormattedMessage id="next.enters" />
                  </span>
                ) : team.lineup.bench.includes(id) ? (
                  <span className="shrink-0 text-xs text-text-muted">
                    <FormattedMessage id="next.bench" />
                  </span>
                ) : null}
              </>
            )
            return (
              <li key={id}>
                {onAsk ? (
                  <button
                    type="button"
                    data-testid={`next-player-${id}`}
                    onClick={() => {
                      onAsk({ kind: 'player', side, playerId: id })
                    }}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl px-1 text-left hover:bg-surface-muted"
                  >
                    {body}
                  </button>
                ) : (
                  <div className="flex min-h-11 items-center gap-2 px-1">{body}</div>
                )}
              </li>
            )
          })}
          {members.length === 0
            ? null
            : Array.from({ length: empty }, (_, index) => (
                <li key={`place-${index}`}>
                  {onAsk ? (
                    <button
                      type="button"
                      data-testid={`next-place-${side}`}
                      aria-label={intl.formatMessage(
                        { id: 'nextMatch.place.fill' },
                        { team: name },
                      )}
                      onClick={() => {
                        onAsk({ kind: 'place', side })
                      }}
                      className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-dashed border-border px-2 text-left text-sm text-text-muted hover:bg-surface-muted"
                    >
                      <Plus aria-hidden="true" className="size-4" />
                      <FormattedMessage id={index < open ? 'nextMatch.loser' : 'nextMatch.place'} />
                    </button>
                  ) : (
                    <div className="flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-border px-2 text-sm text-text-muted">
                      <FormattedMessage id={index < open ? 'nextMatch.loser' : 'nextMatch.place'} />
                    </div>
                  )}
                </li>
              ))}
        </ul>
      )}
      {members.length === 0 ? (
        <p className="px-1 pb-1 text-sm text-text-muted">
          <FormattedMessage id="next.noLineup" />
        </p>
      ) : null}
    </div>
  )
}

/**
 * The next match: the usual rules as one tap each, then both sides as rows of
 * players. A tap on a player, an empty place or the name of the side coming
 * in changes just that (`FillPlace`); the full lineup editor stays one tap
 * away for formation and places on the pitch.
 */
export function NextMatchPanel({
  matchUp,
  squad,
  bonds,
  readOnly = false,
}: {
  matchUp: MatchUp
  squad: Squad
  bonds: Bonds
  /** For whoever may not run the board: the same picture, nothing to tap. */
  readOnly?: boolean
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const [adjusting, setAdjusting] = useState(false)
  const [target, setTarget] = useState<FillTarget>()
  const { options, selected, pair, shown, picks, line, hint, entry } = matchUp
  const kind = selected?.choice.kind
  const bare = kind === 'bare'
  const entering = new Set(
    line.flatMap((row) =>
      row.standing.where === 'next' && row.outsideFor > 0 ? [row.playerId] : [],
    ),
  )
  /* The rules are chips; what is rare at the pitch waits behind "Mais opções". */
  const chips = options.filter(
    (option) =>
      option.number === undefined && (option.choice.kind !== 'bare' || option === selected),
  )
  const rare = options.filter((option) => !chips.includes(option))
  const onAsk = readOnly || bare ? undefined : setTarget
  /* A side nobody knows yet cannot be placed on a pitch. */
  const open = shown.home.kind === 'winner' || shown.away.kind === 'winner'

  return (
    <div className="@container flex flex-col gap-3" data-testid="next-match-panel">
      {readOnly ? null : (
        <div className="flex items-start gap-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
            {chips.map((option) => (
              <Chip
                key={option.key}
                active={option.key === selected?.key}
                data-testid={`next-${option.key.split(':')[0] ?? ''}`}
                onClick={() => {
                  matchUp.choose(option.key)
                  setAdjusting(false)
                }}
              >
                {optionLabel(intl, matchUp, option)}
              </Chip>
            ))}
          </div>
          {matchUp.touched ? (
            <IconButton
              label={intl.formatMessage({ id: 'nextMatch.reset' })}
              data-testid="next-reset"
              onClick={() => {
                matchUp.reset()
                setAdjusting(false)
              }}
            >
              <RotateCcw aria-hidden="true" />
            </IconButton>
          ) : null}
          {rare.length === 0 ? null : (
            <Menu
              trigger={
                <IconButton
                  label={intl.formatMessage({ id: 'nextMatch.more' })}
                  data-testid="next-more"
                >
                  <Ellipsis aria-hidden="true" />
                </IconButton>
              }
            >
              {rare.map((option) => (
                <MenuItem
                  key={option.key}
                  testId={`next-${option.key.split(':')[0] ?? ''}`}
                  onSelect={() => {
                    matchUp.choose(option.key)
                    setAdjusting(false)
                  }}
                >
                  {optionLabel(intl, matchUp, option)}
                </MenuItem>
              ))}
            </Menu>
          )}
        </div>
      )}
      {hint === undefined ? null : (
        <p className="text-sm text-text-muted" data-testid="next-hint">
          {hint.kind === 'draw' ? (
            <FormattedMessage id="nextMatch.hint.draw" />
          ) : (
            <FormattedMessage
              id="nextMatch.hint.streak"
              values={{ team: teamName(hint.team), wins: hint.wins }}
            />
          )}
        </p>
      )}

      {kind === 'teams' && matchUp.teams.length > 2 && !readOnly ? (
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

      {adjusting && !bare && !readOnly && !open ? (
        <LineupEditor
          teams={[pair.home, pair.away]}
          squad={squad}
          bonds={bonds}
          onEdit={(edit) => {
            matchUp.adjust(edit.teams)
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-2 @xs:grid-cols-2">
          {(['home', 'away'] as const).map((side) => {
            const there: PreviewSide = shown[side]
            return there.kind === 'winner' ? (
              <WinnerColumn key={side} side={side} of={there.of} />
            ) : (
              <SideColumn
                key={side}
                side={side}
                team={there.sheet}
                open={there.open}
                squad={squad}
                entering={entering}
                canChange={entry.sides.includes(side)}
                onAsk={onAsk}
              />
            )
          })}
        </div>
      )}
      {bare || readOnly || open ? null : (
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
      <FillPlace
        target={target}
        onClose={() => {
          setTarget(undefined)
        }}
        matchUp={matchUp}
        squad={squad}
      />
    </div>
  )
}
