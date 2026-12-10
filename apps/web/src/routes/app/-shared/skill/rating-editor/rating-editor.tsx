import {
  AttributeGroup,
  balanceTeams,
  displayName,
  fitToBand,
  medianScore,
  neutralScore,
  overallOf,
  ratingWithOverall,
  type Attributes,
  type Membership,
  type PlayerId,
  type SkillScore,
} from '@repo/domain'
import { Dialog } from '@base-ui/react/dialog'
import { Users, X } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip, chipClass } from '@/components/ui/chip'
import { FieldHelp } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet, useOpenChangeComplete } from '@/components/ui/sheet'
import { ToastAnchor } from '@/components/ui/toast'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { AttributeFields } from '../attribute-editor'
import { GuideHelp } from '../attribute-guide/guide-help'
import { BulkBar } from '../attribute-table/bulk-edit'
import { type Rival } from './duel'
import { Ladder } from './ladder'
import { PlayerPanel } from './player-panel'
import {
  countsOn,
  placedOn,
  rungsFor,
  valueOn,
  type ScaleAttribute,
  type ScaleEntry,
  type ScalePerson,
} from './scale'
import { TeamPreview, fewestTeams, mostTeams, type TestPlayer, type TestTeam } from './team-preview'

const attributes: readonly ScaleAttribute[] = ['overall', ...AttributeGroup.options]

/* A pelada's usual team, to start from: the organizer picks how many teams. */
const usualTeam = 7
/* The balancer makes no teams of fewer. */
const fewestPlayers = 4

function teamsOf(pool: readonly TestPlayer[], teamCount: number): TestTeam[] | undefined {
  if (pool.length < fewestPlayers) return undefined
  const byId = new Map(pool.map((each) => [each.player.id, each]))
  const result = balanceTeams({
    players: pool.map(({ player, rating }) => ({
      id: player.id,
      rating,
      position: player.position,
      otherPositions: player.otherPositions,
    })),
    teamCount: Math.max(fewestTeams, Math.min(teamCount, Math.floor(pool.length / 2))),
  })
  return result.teams.map((team) => ({
    average: team.average,
    players: team.playerIds.flatMap((id) => byId.get(id) ?? []).sort((a, b) => b.rating - a.rating),
  }))
}

/**
 * The whole group on one scale, one number at a time (architecture.md section 18, "Skill and friendship").
 * It edits the table's own draft and is saved by the table's own save: this
 * holds no numbers of its own, so the two can be switched between freely.
 */
export function RatingEditor({
  open,
  onOpenChange,
  people,
  draftCount,
  conflicts,
  saving,
  onEdit,
  onRevert,
  onKeepMine,
  onSave,
  onDiscard,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Keep it stable between renders: the test teams are made again when it changes. */
  people: readonly ScalePerson[]
  draftCount: number
  conflicts: number
  saving: boolean
  /** One more edit in the table's draft. */
  onEdit: (membership: Membership, attributes: Attributes) => void
  /** Drops a player's unsaved edits. */
  onRevert: (membershipId: Membership['id']) => void
  /** Keeps a player's unsaved edits over what someone else saved meanwhile. */
  onKeepMine: (membershipId: Membership['id']) => void
  onSave: () => void
  onDiscard: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const onOpenChangeComplete = useOpenChangeComplete()
  const [attribute, setAttribute] = useState<ScaleAttribute>('overall')
  const [selectedId, setSelectedId] = useState<PlayerId>()
  const [dueling, setDueling] = useState(false)
  const [sheet, setSheet] = useState<'teams' | 'attributes' | 'fit'>()
  const [pickedTeams, setPickedTeams] = useState<number>()

  const entries: ScaleEntry[] = people
    .map((person) => ({
      person,
      value: valueOn(person.attributes, person.player.position, attribute),
    }))
    .filter(({ person, value }) => value !== null || countsOn(person.player.position, attribute))
    .sort((a, b) =>
      displayName(a.person.player).localeCompare(displayName(b.person.player), 'pt-BR'),
    )
  const unrated = entries.filter((entry) => entry.value === null)
  const byScore = new Map<number, ScaleEntry[]>()
  const values: number[] = []
  for (const entry of entries) {
    if (entry.value === null) continue
    values.push(entry.value)
    const here = byScore.get(entry.value)
    if (here) here.push(entry)
    else byScore.set(entry.value, [entry])
  }
  const median = medianScore(values)
  const fit = fitToBand(values)
  const selected = entries.find((entry) => entry.person.player.id === selectedId)
  const attributeLabel = intl.formatMessage({
    id: attribute === 'overall' ? 'attribute.overall' : `attribute.group.${attribute}`,
  })

  /* The balancer reads the Nota: the draft's overall goes through the same blend. */
  const pool = useMemo(
    () =>
      people.flatMap((person): TestPlayer[] => {
        const overall = overallOf(person.attributes, person.player.position)
        if (overall === null || person.rating === undefined) return []
        return [{ player: person.player, rating: ratingWithOverall(person.rating, overall).value }]
      }),
    [people],
  )
  /* Made after the move has been drawn, never in its way. */
  const settledPool = useDeferredValue(pool)
  const teamCount =
    pickedTeams ?? Math.min(mostTeams, Math.max(fewestTeams, Math.round(pool.length / usualTeam)))
  const teams = useMemo(() => teamsOf(settledPool, teamCount), [settledPool, teamCount])

  function select(playerId: PlayerId | undefined): void {
    setSelectedId(playerId)
    setDueling(false)
  }

  function place(person: ScalePerson, score: SkillScore): void {
    onEdit(person.membership, placedOn(person.attributes, person.player.position, attribute, score))
  }

  /* A first rating from a band or a comparison goes on to the next one waiting. */
  function placeThenNext(entry: ScaleEntry, score: SkillScore): void {
    place(entry.person, score)
    if (entry.value !== null) return
    const next = unrated.find((other) => other.person.player.id !== entry.person.player.id)
    if (next) select(next.person.player.id)
  }

  function applyFit(): void {
    if (!fit) return
    for (const entry of entries) {
      if (entry.value === null) continue
      const to = fit.apply(entry.value)
      if (to !== entry.value) place(entry.person, to)
    }
  }

  const title = intl.formatMessage({ id: 'ratingScale.title' })
  const teamsTitle = intl.formatMessage({ id: 'ratingScale.teams.title' })
  const closeLabel = intl.formatMessage({ id: 'common.close' })

  function panel() {
    if (!selected) return null
    const { person } = selected
    const id = person.player.id
    const others = entries.filter((entry) => entry.person.player.id !== id)
    const rivals: Rival[] = others
      .flatMap((entry) =>
        entry.value === null ? [] : [{ player: entry.person.player, value: entry.value }],
      )
      .sort((a, b) => a.value - b.value)
    const projected =
      person.rating === undefined
        ? null
        : ratingWithOverall(person.rating, overallOf(person.attributes, person.player.position))
    return (
      <PlayerPanel
        entry={selected}
        attribute={attribute}
        attributeLabel={attributeLabel}
        others={rivals.map((rival) => rival.value)}
        sameRung={rivals
          .filter((rival) => rival.value === selected.value)
          .map((rival) => displayName(rival.player))}
        rivals={rivals}
        projected={projected === null || projected.provisional ? null : projected.value}
        start={median ?? neutralScore}
        dueling={dueling}
        onDuelChange={setDueling}
        onPlace={(score, then) => {
          if (then === 'next') placeThenNext(selected, score)
          else place(person, score)
        }}
        onRevert={() => {
          onRevert(person.membership.id)
        }}
        onKeepMine={() => {
          onKeepMine(person.membership.id)
        }}
        onAttributes={() => {
          setSheet('attributes')
        }}
        onDeselect={() => {
          select(undefined)
        }}
      />
    )
  }

  function preview() {
    return (
      <TeamPreview
        teams={teams}
        left={people.length - pool.length}
        teamCount={teamCount}
        onTeamCountChange={setPickedTeams}
        onShow={(playerId) => {
          /* Their overall is what the teams read, so that is the scale to see them on. */
          setAttribute('overall')
          select(playerId)
          setSheet(undefined)
        }}
      />
    )
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
    >
      <Dialog.Portal>
        <Dialog.Popup
          className="pt-safe pb-safe @container/scale fixed inset-0 z-30 flex flex-col gap-2 bg-surface text-text"
          data-testid="scale-editor"
        >
          <div className="flex shrink-0 items-center gap-1 px-4 pt-2 md:px-6">
            <Dialog.Title className="min-w-0 truncate text-xl font-semibold">{title}</Dialog.Title>
            <FieldHelp label={title} help={intl.formatMessage({ id: 'ratingScale.help' })} />
            <span className="flex-1" />
            <button
              type="button"
              data-testid="scale-teams-open"
              className={cn(chipClass(false), 'shrink-0 px-3 max-md:min-w-11 @4xl/scale:hidden')}
              onClick={() => {
                setSheet('teams')
              }}
            >
              <Users aria-hidden="true" className="size-4" />
              <span className="sr-only @md/scale:not-sr-only">{teamsTitle}</span>
            </button>
            <GuideHelp look="button" target="scale" />
            <IconButton
              label={closeLabel}
              data-testid="scale-close"
              onClick={() => {
                onOpenChange(false)
              }}
            >
              <X aria-hidden="true" />
            </IconButton>
          </div>
          <ToastAnchor />

          <div
            role="group"
            aria-label={intl.formatMessage({ id: 'ratingScale.attribute' })}
            className="scroll-strip flex shrink-0 gap-1.5 overflow-x-auto px-4 md:px-6"
          >
            {attributes.map((each) => (
              <Chip
                key={each}
                active={each === attribute}
                className="shrink-0"
                data-testid={`scale-attribute-${each}`}
                onClick={() => {
                  setAttribute(each)
                  setDueling(false)
                }}
              >
                {each === 'overall' ? (
                  <FormattedMessage id="ratingScale.overall" />
                ) : (
                  <FormattedMessage id={`attribute.group.${each}`} />
                )}
              </Chip>
            ))}
          </div>

          <div className="flex shrink-0 flex-col gap-1 px-4 text-sm text-text-muted md:px-6">
            <p data-testid="scale-summary">
              {median === null ? (
                <FormattedMessage id="ratingScale.summary.none" />
              ) : (
                <FormattedMessage
                  id="ratingScale.summary"
                  values={{
                    rated: values.length,
                    median: format.score(median),
                    bottom: format.score(Math.min(...values)),
                    top: format.score(Math.max(...values)),
                  }}
                />
              )}
            </p>
            {fit ? (
              <p className="flex flex-wrap items-center gap-x-2" data-testid="scale-fit">
                <FormattedMessage id="ratingScale.fit.note" />
                <button
                  type="button"
                  data-testid="scale-fit-open"
                  className="inline-flex min-h-11 items-center font-semibold text-text underline underline-offset-4 md:min-h-8"
                  onClick={() => {
                    setSheet('fit')
                  }}
                >
                  <FormattedMessage id="ratingScale.fit.open" />
                </button>
              </p>
            ) : null}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2 px-4 md:px-6 @4xl/scale:flex-row @4xl/scale:gap-4">
            <Ladder
              rungs={rungsFor(values)}
              byScore={byScore}
              unrated={unrated}
              median={median}
              selected={selected}
              onSelect={select}
              onPlace={place}
            />
            <aside className="scroll-thin flex shrink-0 flex-col gap-3 @4xl/scale:w-96 @4xl/scale:overflow-y-auto @4xl/scale:pb-2 @7xl/scale:w-1/2 @7xl/scale:flex-row @7xl/scale:overflow-visible">
              <div className="min-w-0 @7xl/scale:flex-1 @7xl/scale:overflow-y-auto">
                {panel() ?? (
                  <p className="hidden rounded-xl border border-dashed border-border p-3 text-sm text-text-muted @4xl/scale:block">
                    <FormattedMessage id="ratingScale.player.none" />
                  </p>
                )}
              </div>
              <div className="hidden min-w-0 flex-col gap-2 @4xl/scale:flex @7xl/scale:flex-1 @7xl/scale:overflow-y-auto">
                <h3 className="font-semibold">{teamsTitle}</h3>
                {preview()}
              </div>
            </aside>
          </div>

          {draftCount > 0 ? (
            <div className="shrink-0 px-4 pb-2 md:px-6">
              <BulkBar
                compact
                count={draftCount}
                conflicts={conflicts}
                saving={saving}
                onSave={onSave}
                onDiscard={onDiscard}
              />
            </div>
          ) : null}

          <Sheet
            labels={{ close: closeLabel }}
            open={sheet === 'teams'}
            onOpenChange={(next) => {
              if (!next) setSheet(undefined)
            }}
            title={teamsTitle}
            testId="scale-teams-sheet"
          >
            {preview()}
          </Sheet>
          <Sheet
            labels={{ close: closeLabel }}
            open={sheet === 'attributes' && selected !== undefined}
            onOpenChange={(next) => {
              if (!next) setSheet(undefined)
            }}
            title={selected ? displayName(selected.person.player) : ''}
            description={intl.formatMessage({ id: 'snapshot.sheet.description' })}
            actions={<GuideHelp look="button" target="scale" />}
            testId="scale-attributes-sheet"
            footer={
              <div className="flex sm:justify-end">
                <Button
                  className="w-full sm:w-auto"
                  onClick={() => {
                    setSheet(undefined)
                  }}
                >
                  <FormattedMessage id="snapshot.sheet.done" />
                </Button>
              </div>
            }
          >
            {selected ? (
              <AttributeFields
                key={selected.person.player.id}
                attributes={selected.person.attributes}
                position={selected.person.player.position}
                peers={people
                  .filter((person) => person !== selected.person)
                  .map((person) => ({
                    attributes: person.attributes,
                    position: person.player.position,
                  }))}
                onChange={(next) => {
                  onEdit(selected.person.membership, next)
                }}
              />
            ) : null}
          </Sheet>
          <Sheet
            labels={{ close: closeLabel }}
            open={sheet === 'fit' && fit !== undefined}
            onOpenChange={(next) => {
              if (!next) setSheet(undefined)
            }}
            title={intl.formatMessage({ id: 'ratingScale.fit.title' })}
            description={
              fit
                ? intl.formatMessage(
                    { id: 'ratingScale.fit.description' },
                    {
                      median: format.score(fit.from.median),
                      toMedian: format.score(fit.to.median),
                      top: format.score(fit.from.top),
                      toTop: format.score(fit.to.top),
                      bottom: format.score(fit.from.bottom),
                      toBottom: format.score(fit.to.bottom),
                      count: values.filter((value) => fit.apply(value) !== value).length,
                    },
                  )
                : ''
            }
            testId="scale-fit-sheet"
            footer={
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSheet(undefined)
                  }}
                >
                  <FormattedMessage id="common.cancel" />
                </Button>
                <Button
                  data-testid="scale-fit-confirm"
                  onClick={() => {
                    applyFit()
                    setSheet(undefined)
                  }}
                >
                  <FormattedMessage id="ratingScale.fit.confirm" />
                </Button>
              </div>
            }
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
