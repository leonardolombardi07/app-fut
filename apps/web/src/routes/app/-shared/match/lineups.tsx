import {
  formationsOf,
  keepFormation,
  makeDefaultFormation,
  matchPerformances,
  reinforcementsOf,
  sideNow,
  sideStart,
  squadOf,
  type BoardTeam,
  type Bonds,
  type Match,
  type MatchEvent,
  type PlayerId,
  type TeamSheet,
} from '@repo/domain'
import { Palette, Pencil, RectangleHorizontal, RectangleVertical } from 'lucide-react'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { Tooltip } from '@/components/ui/tooltip'
import { correctLineups, type GroupInsights } from '@/lib/data'
import { cn } from '@/lib/cn'
import { KeptFormations } from '../lineup-editor/kept-formations'
import { LineupEditor } from '../lineup-editor/lineup-editor'
import { PitchHeading } from '../lineup-editor/pitch-heading'
import { factLenses, outsiderLenses, useLens, type Lens } from '../lens/lens'
import { LensMenu } from '../lens/lens-menu'
import { FacesToggle } from '../lens/lineup-faces'
import { Pitch } from '../pitch'
import { ShareLineups } from '../share/share-lineups'
import { PlayerMarker } from '../player-marker'
import { PlayerLink } from '../player-peek'
import { type Squad } from '../use-squad'
import { useTeamName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'

type Moment = 'start' | 'end'

/* Lying down, each half needs about this much width for a line of markers. */
const flatFrom = 520

/**
 * Lying down where there is room, standing up where it is narrow, until
 * someone turns it. The room is the pitch's own: beside the timeline a wide
 * window can still leave it a narrow column.
 */
function useOrientation(): [(element: HTMLDivElement | null) => () => void, boolean, () => void] {
  const [chosen, setChosen] = useState<boolean>()
  const [roomy, setRoomy] = useState(false)
  /* A callback ref, so the pitch is measured again when it comes back from the editor. */
  const measure = useCallback((element: HTMLDivElement | null) => {
    if (!element) return () => undefined
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setRoomy(entry.contentRect.width >= flatFrom)
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [])
  const flat = chosen ?? roomy
  return [
    measure,
    flat,
    () => {
      setChosen(!flat)
    },
  ]
}

/**
 * Both sides on one pitch, facing each other, standing up or lying down. The
 * lens says what each player shows.
 */
export function Lineups({
  match,
  events,
  squad,
  bonds,
  insights,
  teams,
  onTeamEdit,
  editable,
  member,
  onColours,
  teamName,
  reinforcements,
  editRequest,
}: {
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  bonds: Bonds
  insights: GroupInsights
  /**
   * The teams as they are now (the pelada's of the day, a championship's), whose
   * formations a correction picks from, only while a side's team still exists.
   */
  teams: readonly BoardTeam[]
  /** Writes one team's own edit, such as a formation it keeps: live. */
  onTeamEdit: (team: BoardTeam, next: BoardTeam) => void
  editable: boolean
  /** Under the sides, asking for a reforco and the list of who is one: by the screen, which knows who may be asked. */
  reinforcements?: ReactNode
  /** In place of a side's name, such as a link to its team's page. */
  teamName?: ((team: TeamSheet) => ReactNode) | undefined
  /** Opens what each side wore, from its badge over the pitch. */
  onColours?: (() => void) | undefined
  /** Outsiders see what happened in the match, never the group's numbers. */
  member: boolean
  /** Each new value opens the editor, as its own button does: a nudge elsewhere on the page. */
  editRequest?: number | undefined
}) {
  const intl = useIntl()
  const called = useTeamName()
  const [moment, setMoment] = useState<Moment>('start')
  const [lens, setLens] = useState<Lens>('performance')
  const [draft, setDraft] = useState<TeamSheet[]>()
  const [measured, flat, turn] = useOrientation()
  const [saving, setSaving] = useState(false)
  const performances = useMemo(() => matchPerformances(match, events), [match, events])
  const read = useLens(lens, squad, insights, performances)

  const startHome = sideStart(match, events, 'home')
  const startAway = sideStart(match, events, 'away')
  /* Asked from elsewhere on the page ("Escalar"): open the editor once per ask. */
  const [askedEdit, setAskedEdit] = useState(editRequest)
  /* Opened to check who played: saving says so even when nothing moved. */
  const [confirming, setConfirming] = useState(false)
  if (editRequest !== askedEdit) {
    setAskedEdit(editRequest)
    if (editable && startHome && startAway) {
      setMoment('start')
      setDraft([startHome, startAway])
      setConfirming(true)
    }
  }
  const sideAt = moment === 'start' ? sideStart : sideNow
  const home = sideAt(match, events, 'home')
  const away = sideAt(match, events, 'away')
  if (!startHome || !startAway || !home || !away) return null
  const substituted = events.some((event) => event.type === 'substitution')
  const original = [startHome, startAway]

  if (draft) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-text-muted">
          <FormattedMessage id="match.lineups.editing" />
        </p>
        {/* A draft on purpose: both sides become one correction. Names and colours are history. */}
        <LineupEditor
          teams={draft}
          squad={squad}
          bonds={bonds}
          insights={insights}
          shapes
          teamShape={(side, change) => {
            /* The team as it is now, whose formations a side picks from: only while it still exists. */
            const team = teams.find((row) => row.id === side.id)
            return (
              <KeptFormations
                teamName={called(side)}
                lineup={side.lineup}
                kept={team === undefined ? undefined : formationsOf(team)}
                onLineup={change}
                onKeep={(shape) => {
                  const next = team && keepFormation(team, shape)
                  if (team && next) onTeamEdit(team, next)
                }}
                onDefault={(index) => {
                  const next = team && makeDefaultFormation(team, index)
                  if (team && next) onTeamEdit(team, next)
                }}
              />
            )
          }}
          onEdit={(edit) => {
            setDraft(edit.teams)
          }}
        />
        <div className="flex gap-2">
          <Button
            fullWidth
            pending={saving}
            data-testid="lineups-save"
            onClick={() => {
              setSaving(true)
              void saveLineups(match, original, draft, confirming).then((saved) => {
                setSaving(false)
                if (saved) setDraft(undefined)
              })
            }}
          >
            <FormattedMessage id="match.lineups.save" />
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setDraft(undefined)
            }}
          >
            <FormattedMessage id="match.lineups.cancel" />
          </Button>
        </div>
      </div>
    )
  }

  const recorded = squadOf(home.lineup).length + squadOf(away.lineup).length > 0

  function marker(team: TeamSheet, playerId: PlayerId) {
    const person = squad.byId.get(playerId)
    if (!person) return null
    return (
      /* The whole marker opens the player beside the match. */
      <PlayerLink
        playerId={playerId}
        testId={`lineup-player-${playerId}`}
        className="flex w-full justify-center rounded-lg py-1 focus-visible:outline-2 focus-visible:outline-action"
      >
        <PlayerMarker
          person={person}
          colours={team.colours}
          lens={lens}
          value={read(playerId)}
          performance={performances.get(playerId)}
        />
      </PlayerLink>
    )
  }

  function half(team: TeamSheet, flipped: boolean) {
    return (
      <Pitch
        lineup={team.lineup}
        flipped={flipped}
        landscape={flat}
        renderPlace={({ playerId, role }) =>
          playerId === null ? (
            <span className="flex size-11 items-center justify-center rounded-full border-2 border-dashed border-pitch-line text-xs font-bold">
              <FormattedMessage id={`slot.${role}`} />
            </span>
          ) : (
            marker(team, playerId)
          )
        }
      />
    )
  }

  return (
    <div ref={measured} className="flex flex-col gap-3" data-testid="lineups">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {recorded ? (
          <LensMenu
            value={lens}
            onValueChange={setLens}
            options={member ? factLenses : outsiderLenses}
            attributes={member}
          />
        ) : null}
        {recorded ? <FacesToggle /> : null}
        {recorded ? (
          <IconButton
            label={intl.formatMessage({
              id: flat ? 'match.lineups.upright' : 'match.lineups.flat',
            })}
            data-testid="lineups-orientation"
            className="ml-auto"
            onClick={turn}
          >
            {flat ? (
              <RectangleVertical aria-hidden="true" />
            ) : (
              <RectangleHorizontal aria-hidden="true" />
            )}
          </IconButton>
        ) : null}
        {recorded ? <ShareLineups source={{ kind: 'match', match, home, away }} /> : null}
        {substituted ? (
          <div className="w-full sm:w-80">
            <Segmented
              label={intl.formatMessage({ id: 'match.lineups.moment' })}
              value={moment}
              onValueChange={setMoment}
              options={[
                { value: 'start', label: intl.formatMessage({ id: 'match.lineups.start' }) },
                {
                  value: 'end',
                  label: intl.formatMessage({
                    id: match.status === 'live' ? 'match.lineups.now' : 'match.lineups.end',
                  }),
                },
              ]}
            />
          </div>
        ) : null}
      </div>

      {reinforcements}

      {recorded ? (
        <>
          {/* Home, its half, away's half, away: so standing up; lying down, two headings side by side. */}
          <div
            data-flat={flat ? '' : undefined}
            data-testid="lineups-pitch"
            className="flex flex-col overflow-hidden rounded-2xl flat:grid flat:grid-cols-2"
          >
            <PitchHeading
              team={home}
              name={teamName?.(home)}
              className="flat:order-1"
              badge={onColours ? <ColoursCue team={home} onOpen={onColours} /> : undefined}
            />
            <div
              className="flex flex-col flat:order-3 flat:col-span-2 flat:flex-row"
              data-testid="field"
            >
              {half(home, true)}
              {half(away, false)}
            </div>
            <PitchHeading
              team={away}
              name={teamName?.(away)}
              className="flat:order-2"
              badge={onColours ? <ColoursCue team={away} onOpen={onColours} /> : undefined}
            />
          </div>

          {home.lineup.bench.length + away.lineup.bench.length === 0 ? null : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[home, away].map((team) => (
                <section key={team.id} className="min-w-0 rounded-2xl bg-surface-muted p-3">
                  <h3 className="text-sm font-semibold">
                    <FormattedMessage id="match.lineups.bench" values={{ team: called(team) }} />
                  </h3>
                  <ul className={cn('mt-3 grid grid-cols-4 gap-2')}>
                    {team.lineup.bench.map((id) => (
                      <li key={id} className="flex min-w-0 justify-center">
                        {marker(team, id)}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {lens === 'performance' ? (
            <details className="text-sm text-text-muted">
              <summary className="min-h-11 cursor-pointer py-2 font-semibold">
                <FormattedMessage id="performance.how" />
              </summary>
              <p>
                <FormattedMessage id="performance.explain" />
              </p>
            </details>
          ) : null}
        </>
      ) : (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-text-muted">
          <FormattedMessage id="match.lineups.none" />
        </p>
      )}

      {editable ? (
        <Button
          variant="secondary"
          data-testid="lineups-edit"
          onClick={() => {
            setMoment('start')
            setDraft(original)
            setConfirming(false)
          }}
        >
          <Pencil aria-hidden="true" className="size-4" />
          <FormattedMessage id="match.lineups.edit" />
        </Button>
      ) : null}
    </div>
  )
}

/** A side's badge with a brush: what it wore in this match, to change. */
function ColoursCue({ team, onOpen }: { team: TeamSheet; onOpen: () => void }) {
  const intl = useIntl()
  const called = useTeamName()
  const label = intl.formatMessage({ id: 'match.colours.edit' }, { team: called(team) })
  return (
    <Tooltip label={label}>
      <button
        type="button"
        data-testid={`match-colours-cue-${team.id}`}
        className="-my-1 inline-flex min-h-11 shrink-0 items-center rounded-full focus-visible:outline-2 focus-visible:outline-on-pitch"
        onClick={onOpen}
      >
        <span className="flex h-7 items-center gap-0.5 rounded-full border border-border bg-surface pr-1.5 text-text">
          <TeamMark
            team={team}
            name={called(team)}
            size="sm"
            className="-my-px -ml-px size-7 rounded-full"
          />
          <Palette aria-hidden="true" className="size-3.5" />
        </span>
        <span className="sr-only">{label}</span>
      </button>
    </Tooltip>
  )
}

/**
 * Only the sides that changed, in one command, or both when the lineups were
 * opened to confirm who played: then an unchanged side is said to be right.
 * Reforcos stay marked while they stay in the side.
 */
function saveLineups(
  match: Match,
  original: readonly TeamSheet[],
  next: readonly TeamSheet[],
  confirm: boolean,
): Promise<boolean> {
  const changes = next.flatMap((side) => {
    const before = original.find((row) => row.id === side.id)?.lineup
    return !confirm && JSON.stringify(before) === JSON.stringify(side.lineup)
      ? []
      : [{ teamId: side.id, lineup: side.lineup, reinforcements: reinforcementsOf(side) }]
  })
  return changes.length === 0
    ? Promise.resolve(true)
    : correctLineups({ matchId: match.id, changes })
}
