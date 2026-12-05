import {
  mayAddReinforcement,
  reinforcementsOf,
  sides,
  squadOf,
  type PlayerId,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { HandHelping, Search, X } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { PlayerAvatar } from '../player-avatar'
import { PlayerLink } from '../player-peek'
import { nameOf, type Squad } from '../use-squad'
import { useTeamName } from '@/lib/team-label'

/** How long a reforco lends a hand: this match alone, or the rest of the day or championship. */
export type ReinforcementScope = 'match' | 'whole'

/** The words of each scope where they are asked: a pelada's or a championship's. */
export type ScopeWords = {
  match: 'reinforcement.scope.match' | 'reinforcement.scope.game'
  whole: 'reinforcement.scope.day' | 'reinforcement.scope.championship'
}

/**
 * Who of each side is a reforco, and for an organizer the way to ask for one
 * (architecture.md section 18, "Reforcos"). Quiet: nothing at all for a
 * match with none, unless the viewer may ask.
 */
export function Reinforcements({
  home,
  away,
  squad,
  candidates,
  editable,
  words,
  whole,
  onAsk,
  onRemove,
}: {
  home: TeamSheet
  away: TeamSheet
  squad: Squad
  /** Who may be asked, besides those already on either side. */
  candidates: readonly PlayerId[]
  editable: boolean
  words: ScopeWords
  /** Whether a side's team still exists to carry a reforco beyond this match. */
  whole: (side: Side) => boolean
  onAsk: (side: Side, playerId: PlayerId, scope: ReinforcementScope) => Promise<boolean>
  onRemove: (side: Side, playerId: PlayerId) => Promise<boolean>
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const [asking, setAsking] = useState(false)
  const bySide = { home, away }
  const marked = sides.flatMap((side) =>
    reinforcementsOf(bySide[side]).map((playerId) => ({ side, playerId })),
  )
  /*
   * Only a side whose people are known takes one: added to a match logged as a
   * score alone, a reforco would become all of that side, and lineups are
   * never guessed (section 18).
   */
  const askable = sides.filter((side) => squadOf(bySide[side].lineup).length > 0)
  const asks = editable && askable.length > 0
  if (marked.length === 0 && !asks) return null

  return (
    <section
      aria-labelledby="reinforcements-heading"
      className="flex flex-wrap items-center gap-2"
      data-testid="reinforcements"
    >
      <h3 id="reinforcements-heading" className="text-sm font-semibold text-text-muted">
        <FormattedMessage id="reinforcement.title" />
      </h3>
      <ul className="flex flex-wrap items-center gap-2">
        {marked.map(({ side, playerId }) => {
          const team = bySide[side]
          const person = squad.byId.get(playerId)
          const name = nameOf(squad, playerId)
          return (
            <li
              key={`${side}/${playerId}`}
              className="flex min-h-11 items-center gap-2 rounded-full border border-border py-1 pr-1 pl-1.5"
              data-testid={`reinforcement-${playerId}`}
            >
              {person ? <PlayerAvatar player={person.player} size="sm" /> : null}
              <span className="flex min-w-0 flex-col leading-tight">
                <PlayerLink
                  playerId={playerId}
                  className="truncate text-sm font-semibold underline-offset-4 hover:underline"
                >
                  {name}
                </PlayerLink>
                <span className="flex items-center gap-1 text-xs text-text-muted">
                  <TeamBadge
                    colours={team.colours}
                    picture={teamPicture(team)}
                    name={teamName(team)}
                    size="sm"
                    className="size-4"
                  />
                  <FormattedMessage id="reinforcement.of" values={{ team: teamName(team) }} />
                </span>
              </span>
              {editable ? (
                <IconButton
                  label={intl.formatMessage(
                    { id: 'reinforcement.remove' },
                    { name, team: teamName(team) },
                  )}
                  className="size-9"
                  data-testid={`reinforcement-remove-${playerId}`}
                  onClick={() => {
                    void onRemove(side, playerId)
                  }}
                >
                  <X aria-hidden="true" className="size-4" />
                </IconButton>
              ) : null}
            </li>
          )
        })}
      </ul>
      {asks ? (
        <Button
          variant="ghost"
          size="sm"
          data-testid="reinforcement-ask"
          onClick={() => {
            setAsking(true)
          }}
        >
          <HandHelping aria-hidden="true" className="size-4" />
          <FormattedMessage id="reinforcement.ask" />
        </Button>
      ) : null}
      {asks ? (
        <AskSheet
          open={asking}
          onOpenChange={setAsking}
          home={home}
          away={away}
          squad={squad}
          candidates={candidates}
          words={words}
          whole={whole}
          onAsk={onAsk}
        />
      ) : null}
    </section>
  )
}

function AskSheet({
  open,
  onOpenChange,
  ...rest
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  home: TeamSheet
  away: TeamSheet
  squad: Squad
  candidates: readonly PlayerId[]
  words: ScopeWords
  whole: (side: Side) => boolean
  onAsk: (side: Side, playerId: PlayerId, scope: ReinforcementScope) => Promise<boolean>
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'reinforcement.ask' })}
      description={intl.formatMessage({ id: 'reinforcement.ask.hint' })}
      testId="reinforcement-sheet"
    >
      {open ? (
        <AskForm
          {...rest}
          onDone={() => {
            onOpenChange(false)
          }}
        />
      ) : null}
    </Sheet>
  )
}

/** Which team, who, and for how long: a form that submits, since a reforco is asked once. */
function AskForm({
  home,
  away,
  squad,
  candidates,
  words,
  whole,
  onAsk,
  onDone,
}: {
  home: TeamSheet
  away: TeamSheet
  squad: Squad
  candidates: readonly PlayerId[]
  words: ScopeWords
  whole: (side: Side) => boolean
  onAsk: (side: Side, playerId: PlayerId, scope: ReinforcementScope) => Promise<boolean>
  onDone: () => void
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const formId = useId()
  const bySide = { home, away }
  const homeCount = squadOf(home.lineup).length
  const awayCount = squadOf(away.lineup).length
  /* The side that is short asks first (fewer people, more need), among those whose people are known. */
  const [side, setSide] = useState<Side>(() =>
    awayCount > 0 && (homeCount === 0 || awayCount < homeCount) ? 'away' : 'home',
  )
  const [playerId, setPlayerId] = useState<PlayerId>()
  const [scope, setScope] = useState<ReinforcementScope>('match')
  const [saving, setSaving] = useState(false)
  const team = bySide[side]
  const playing = new Set([...squadOf(home.lineup), ...squadOf(away.lineup)])
  const options = [...new Set(candidates)]
    .filter((id) => !playing.has(id))
    .flatMap((id) => {
      const person = squad.byId.get(id)
      return person
        ? [
            {
              value: id,
              label: person.name,
              media: <PlayerAvatar player={person.player} size="sm" zoomable={false} />,
            },
          ]
        : []
    })
    .sort((a, b) => a.label.localeCompare(b.label))
  const lasting = whole(side)
  const full = !mayAddReinforcement(team)

  return (
    <form
      id={formId}
      noValidate
      className="flex flex-col gap-5"
      aria-busy={saving}
      onSubmit={(event) => {
        event.preventDefault()
        if (playerId === undefined || full) return
        setSaving(true)
        void onAsk(side, playerId, lasting ? scope : 'match').then((asked) => {
          setSaving(false)
          if (asked) onDone()
        })
      }}
    >
      <SheetFooter>
        <Button
          type="submit"
          form={formId}
          fullWidth
          pending={saving}
          disabled={playerId === undefined || full}
          data-testid="reinforcement-save"
        >
          <FormattedMessage id="reinforcement.save" />
        </Button>
      </SheetFooter>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">
          <FormattedMessage id="reinforcement.team" />
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {sides.map((value) => {
            const sheet = bySide[value]
            const chosen = value === side
            return (
              <button
                key={value}
                type="button"
                disabled={squadOf(sheet.lineup).length === 0}
                aria-pressed={chosen}
                data-testid={`reinforcement-side-${value}`}
                onClick={() => {
                  setSide(value)
                }}
                className={buttonClass({ variant: chosen ? 'primary' : 'secondary' })}
              >
                <TeamBadge
                  colours={sheet.colours}
                  picture={teamPicture(sheet)}
                  name={teamName(sheet)}
                  size="sm"
                />
                <span className="truncate">{teamName(sheet)}</span>
              </button>
            )
          })}
        </div>
      </fieldset>
      <Combobox
        label={intl.formatMessage({ id: 'reinforcement.player' })}
        required
        value={playerId}
        options={options}
        placeholder={intl.formatMessage({
          id: options.length === 0 ? 'reinforcement.player.none' : 'reinforcement.player.pick',
        })}
        disabled={options.length === 0}
        onValueChange={setPlayerId}
        data-testid="reinforcement-player"
      />
      {lasting ? (
        <Segmented
          label={intl.formatMessage({ id: 'reinforcement.scope' })}
          showLabel
          value={scope}
          onValueChange={setScope}
          options={[
            { value: 'match', label: intl.formatMessage({ id: words.match }) },
            { value: 'whole', label: intl.formatMessage({ id: words.whole }) },
          ]}
        />
      ) : (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="reinforcement.scope.only" values={{ team: teamName(team) }} />
        </p>
      )}
      {full ? (
        <p role="alert" className="text-sm text-danger">
          <FormattedMessage id="reinforcement.full" values={{ team: teamName(team) }} />
        </p>
      ) : null}
      {/* Nobody here to lend a hand: the network's players free to play. */}
      <Link
        to="/app/descobrir"
        search={{ aba: 'reforcos' }}
        className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-semibold underline-offset-4 hover:underline"
        data-testid="reinforcement-network"
      >
        <Search aria-hidden="true" className="size-4" />
        <FormattedMessage id="reinforcement.network" />
      </Link>
    </form>
  )
}
