import {
  cardsOf,
  squadOf,
  type GroupId,
  type SessionId,
  type BoardPick,
  type BoardTarget,
  type BoardTeam,
  type TeamId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import {
  Armchair,
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Hand,
  HeartHandshake,
  User,
  UserMinus,
  UserX,
} from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { MenuGroup, MenuItem, MenuLink } from '@/components/ui/menu'
import { CompareIcon } from '../compare-icon'
import { peekOnClick, usePeek } from '../player-peek'
import { type SquadPlayer } from '../use-squad'
import { useTeamName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'

/* The tap and keyboard way of everything dragging does. */

export type PlayerCommands = {
  groupId: GroupId
  /** The session the board is of; absent for a championship's. */
  sessionId: SessionId | undefined
  teams: readonly BoardTeam[]
  /** Absent for who may only look. */
  move?: (pick: BoardPick, target: BoardTarget) => void
  /** What dropping between two cards does. */
  reorder?: (pick: BoardPick, teamId: TeamId, index: number) => void
  share?: (pick: BoardPick, teamId: TeamId) => void
  /** One of the goalkeepers of every team, off their own (architecture.md 18). */
  keeper?: (pick: BoardPick) => void
  /** A shared goalkeeper back among the people waiting: the card is in their column. */
  unkeep?: (pick: BoardPick) => void
  /** They did not come. */
  absent?: (pick: BoardPick) => void
  ties?: (pick: BoardPick) => void
}

function destinations(teams: readonly BoardTeam[], pick: BoardPick) {
  return teams.filter((team) => !squadOf(team.lineup).includes(pick.playerId))
}

export function PlayerMenu({
  pick,
  person,
  commands,
  onTrade,
}: {
  pick: BoardPick
  person: SquadPlayer
  commands: PlayerCommands
  /** Choosing who to trade with needs a list: the panel has it. */
  onTrade: () => void
}) {
  const { groupId, sessionId, teams, move, reorder, share, keeper, unkeep, absent, ties } = commands
  const peek = usePeek()
  const teamName = useTeamName()
  const open = destinations(teams, pick)
  const own = teams.find((team) => team.id === pick.teamId)
  const cards = own ? cardsOf(own) : []
  const place = cards.indexOf(pick.playerId)
  return (
    <>
      <MenuLink
        testId="menu-compare"
        icon={<CompareIcon className="size-5" />}
        link={
          <Link
            to="/app/grupo/$groupId/comparar"
            params={{ groupId }}
            search={{ a: person.id, ...(sessionId === undefined ? {} : { sessao: sessionId }) }}
          />
        }
      >
        <FormattedMessage id="compare.action" />
      </MenuLink>
      <MenuLink
        icon={<User />}
        link={
          <Link
            to="/app/jogador/$playerId"
            params={{ playerId: person.id }}
            onClick={peekOnClick(peek, person.id)}
          />
        }
      >
        <FormattedMessage id="board.profile" />
      </MenuLink>
      {ties ? (
        <MenuItem
          icon={<HeartHandshake />}
          testId="menu-ties"
          onSelect={() => {
            ties(pick)
          }}
        >
          <FormattedMessage id="board.ties" />
        </MenuItem>
      ) : null}
      {reorder && own ? (
        <>
          <MenuItem
            icon={<ArrowUp />}
            testId="menu-up"
            disabled={place <= 0}
            onSelect={() => {
              reorder(pick, own.id, place - 1)
            }}
          >
            <FormattedMessage id="board.card.up" />
          </MenuItem>
          <MenuItem
            icon={<ArrowDown />}
            testId="menu-down"
            disabled={place >= cards.length - 1}
            onSelect={() => {
              reorder(pick, own.id, place + 1)
            }}
          >
            <FormattedMessage id="board.card.down" />
          </MenuItem>
        </>
      ) : null}
      {move && open.length > 0 ? (
        <MenuGroup heading={<FormattedMessage id="board.moveTo" />}>
          {open.map((team) => (
            <MenuItem
              key={team.id}
              testId={`menu-move-${team.id}`}
              icon={
                <TeamMark
                  team={team}
                  name={teamName(team)}
                  size="sm"
                  zoomable={false}
                  className="size-4"
                />
              }
              onSelect={() => {
                move(pick, { kind: 'team', teamId: team.id })
              }}
            >
              {teamName(team)}
            </MenuItem>
          ))}
        </MenuGroup>
      ) : null}
      {share && pick.teamId !== null && open.length > 0 ? (
        <MenuGroup heading={<FormattedMessage id="board.shareTo" />}>
          {open.map((team) => (
            <MenuItem
              key={team.id}
              testId={`share-${team.id}`}
              icon={
                <TeamMark
                  team={team}
                  name={teamName(team)}
                  size="sm"
                  zoomable={false}
                  className="size-4"
                />
              }
              onSelect={() => {
                share(pick, team.id)
              }}
            >
              {teamName(team)}
            </MenuItem>
          ))}
        </MenuGroup>
      ) : null}
      {move ? (
        <MenuItem icon={<ArrowRightLeft />} testId="menu-trade" onSelect={onTrade}>
          <FormattedMessage id="board.trade" />
        </MenuItem>
      ) : null}
      {move && own && !own.lineup.bench.includes(pick.playerId) ? (
        <MenuItem
          icon={<Armchair />}
          testId="menu-bench"
          onSelect={() => {
            move(pick, { kind: 'bench', teamId: own.id })
          }}
        >
          <FormattedMessage id="board.move.bench" values={{ team: teamName(own) }} />
        </MenuItem>
      ) : null}
      {move && pick.teamId !== null ? (
        <MenuItem
          icon={<UserMinus />}
          testId="menu-waiting"
          onSelect={() => {
            move(pick, { kind: 'waiting' })
          }}
        >
          <FormattedMessage id="board.leaveTeam" />
        </MenuItem>
      ) : null}
      {keeper ? (
        <MenuItem
          icon={<Hand />}
          testId="menu-shared-keeper"
          onSelect={() => {
            keeper(pick)
          }}
        >
          <FormattedMessage id="board.sharedKeeper" />
        </MenuItem>
      ) : null}
      {unkeep ? (
        <MenuItem
          icon={<UserMinus />}
          testId="menu-not-shared-keeper"
          onSelect={() => {
            unkeep(pick)
          }}
        >
          <FormattedMessage id="board.notSharedKeeper" />
        </MenuItem>
      ) : null}
      {absent && person.available ? (
        <MenuItem
          icon={<UserX />}
          tone="danger"
          testId="menu-absent"
          onSelect={() => {
            absent(pick)
          }}
        >
          <FormattedMessage id="board.absent" />
        </MenuItem>
      ) : null}
    </>
  )
}

export function PlayerPanelActions({
  pick,
  person,
  commands,
  nameFor,
  onDone,
}: {
  pick: BoardPick
  person: SquadPlayer
  commands: PlayerCommands
  nameFor: (pick: BoardPick) => string
  onDone: () => void
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const peek = usePeek()
  const { groupId, sessionId, teams, move, share, keeper, unkeep, ties } = commands
  const own = teams.find((team) => team.id === pick.teamId)
  const inSquad = own ? squadOf(own.lineup) : []
  const others = teams.flatMap((team) =>
    squadOf(team.lineup)
      .filter((id) => id !== pick.playerId && !(team.id !== own?.id && inSquad.includes(id)))
      .map((playerId) => ({ team, other: { playerId, teamId: team.id } })),
  )

  function act(target: BoardTarget): void {
    move?.(pick, target)
    onDone()
  }

  return (
    <div className="flex flex-col gap-2">
      {move ? (
        <>
          {destinations(teams, pick).map((team) => (
            <Button
              key={team.id}
              variant="secondary"
              data-testid={`move-to-${team.id}`}
              onClick={() => {
                act({ kind: 'team', teamId: team.id })
              }}
            >
              <TeamMark team={team} name={teamName(team)} size="sm" zoomable={false} />
              <FormattedMessage id="board.move.team" values={{ team: teamName(team) }} />
            </Button>
          ))}
          {share && own
            ? destinations(teams, pick).map((team) => (
                <Button
                  key={team.id}
                  variant="secondary"
                  data-testid={`share-to-${team.id}`}
                  onClick={() => {
                    share(pick, team.id)
                    onDone()
                  }}
                >
                  <TeamMark team={team} name={teamName(team)} size="sm" zoomable={false} />
                  <FormattedMessage id="board.share.team" values={{ team: teamName(team) }} />
                </Button>
              ))
            : null}
          {own && !own.lineup.bench.includes(pick.playerId) ? (
            <Button
              variant="secondary"
              data-testid={`move-to-bench-${own.id}`}
              onClick={() => {
                act({ kind: 'bench', teamId: own.id })
              }}
            >
              <FormattedMessage id="board.move.bench" values={{ team: teamName(own) }} />
            </Button>
          ) : null}
          {own ? (
            <Button
              variant="secondary"
              data-testid="move-to-waiting"
              onClick={() => {
                act({ kind: 'waiting' })
              }}
            >
              <FormattedMessage id="board.move.waiting" />
            </Button>
          ) : null}
          {keeper ? (
            <Button
              variant="secondary"
              data-testid="selection-shared-keeper"
              onClick={() => {
                keeper(pick)
                onDone()
              }}
            >
              <FormattedMessage id="board.sharedKeeper" />
            </Button>
          ) : null}
          {unkeep ? (
            <Button
              variant="secondary"
              data-testid="selection-not-shared-keeper"
              onClick={() => {
                unkeep(pick)
                onDone()
              }}
            >
              <FormattedMessage id="board.notSharedKeeper" />
            </Button>
          ) : null}
          {others.length === 0 ? null : (
            <Combobox
              label={intl.formatMessage({ id: 'board.trade.with' })}
              value={undefined}
              placeholder={intl.formatMessage({ id: 'board.trade.choose' })}
              data-testid="trade-with"
              options={others.map(({ team, other }) => ({
                value: `${team.id}/${other.playerId}`,
                label: nameFor(other),
                group: teamName(team),
              }))}
              onValueChange={(value) => {
                const chosen = others.find(
                  ({ team, other }) => `${team.id}/${other.playerId}` === value,
                )
                if (chosen) act({ kind: 'player', pick: chosen.other })
              }}
            />
          )}
        </>
      ) : null}
      {ties ? (
        <Button
          variant="secondary"
          data-testid="selection-ties"
          onClick={() => {
            onDone()
            ties(pick)
          }}
        >
          <FormattedMessage id="board.ties" />
        </Button>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Link
          to="/app/grupo/$groupId/comparar"
          params={{ groupId }}
          search={{ a: person.id, ...(sessionId === undefined ? {} : { sessao: sessionId }) }}
          data-testid="selection-compare"
          className={buttonClass({ variant: 'secondary' })}
        >
          <FormattedMessage id="compare.action" />
        </Link>
        <Link
          to="/app/jogador/$playerId"
          params={{ playerId: person.id }}
          onClick={peekOnClick(peek, person.id)}
          className={buttonClass({ variant: 'secondary' })}
        >
          <FormattedMessage id="board.profile" />
        </Link>
      </div>
    </div>
  )
}
