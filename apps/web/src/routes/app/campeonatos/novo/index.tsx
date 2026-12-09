import {
  estimate,
  givenName,
  playsInUse,
  presetFor,
  type Competition,
  type Group,
  type GroupId,
} from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { useStageNames } from '@/lib/competition/stage-names'
import {
  createChampionship,
  useGroup,
  useGroupCompetitions,
  useGroupPlay,
  useHomeGroupId,
  useMemberships,
  useStanding,
  useVenues,
  useViewer,
} from '@/lib/data'
import { pageHead } from '@/lib/head'
import { NotFound } from '../../-shared/not-found'
import { Screen } from '../../-shared/screen'
import { SteppedForm, useSteppedForm, type Step } from '../../-shared/stepped-form/stepped-form'
import { pickPlay, pickedFacts } from '../-shared/championship-play'
import { parsedDates } from '../-shared/dates-field'
import { useFormatCheck } from '../-shared/stage-builder'
import {
  adjusted,
  blankDraft,
  draftFrom,
  fewestTeams,
  freshFrom,
  presetOf,
  type Draft,
  type Missing,
} from './-index/draft'
import { FormatStep } from './-index/format-step'
import { NewChampionshipSearch } from './-index/search'
import {
  BasicsStep,
  PlayersStep,
  RulesStep,
  WhenStep,
  stepById,
  stepIds,
  type StepId,
} from './-index/steps'
import { Summary } from './-index/summary'

export const Route = createFileRoute('/app/campeonatos/novo/')({
  validateSearch: NewChampionshipSearch,
  head: () => pageHead({ title: 'meta.competition.create.title' }),
  component: NewChampionshipScreen,
})

/** The step that asks for what is missing. */
const stepOf: Record<Missing, StepId> = {
  name: 'basico',
  teams: 'basico',
  format: 'formato',
  dates: 'quando',
  minutes: 'regras',
}

/** How many past championships "Começar de" offers. */
const sourcesShown = 4

function NewChampionshipScreen() {
  const { grupo } = Route.useSearch()
  const viewer = useViewer()
  const home = useHomeGroupId(viewer.playerId)
  const groupId = grupo ?? home
  return groupId === undefined ? <NotFound /> : <Organizers groupId={groupId} />
}

/* A group's championships are created by whoever may manage them there. */
function Organizers({ groupId }: { groupId: GroupId }) {
  const viewer = useViewer()
  const group = useGroup(groupId)
  const { can } = useStanding(groupId, viewer.playerId)
  return group === undefined || !can('competition.manage') ? (
    <NotFound />
  ) : (
    <NewChampionship group={group} />
  )
}

/**
 * One draft, one validation, one call: a name and a few teams, a format,
 * when it is played and how long a game is are enough, and "Criar
 * campeonato" works from any step once they are given. A form that creates
 * something, so it submits (no live edits until the championship exists).
 */
function NewChampionship({ group }: { group: Group }) {
  const intl = useIntl()
  const navigate = useNavigate()
  const names = useStageNames()
  const venues = useVenues()
  const usual = useGroupPlay(group.id)
  const memberships = useMemberships(group.id)
  const competitions = useGroupCompetitions(group.id)
  const form = useSteppedForm<StepId>('basico')
  const { go } = form

  const [draft, setDraft] = useState<Draft>(() => blankDraft(group))
  const [showError, setShowError] = useState(false)
  const [sending, setSending] = useState(false)

  /* What a new one can start from: the latest first, by when they start. */
  const sources = useMemo(
    () =>
      [...competitions]
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
        .slice(0, sourcesShown),
    [competitions],
  )

  function change(next: Partial<Draft>): void {
    setDraft((current) => ({ ...current, ...next }))
  }

  function startFrom(source: Competition | undefined): void {
    const members = new Set(memberships.map((row) => row.playerId))
    /* Whoever was picked stays picked, whichever start is chosen. */
    setDraft((current) =>
      source === undefined
        ? freshFrom(group, current)
        : draftFrom(source, current, names, members, venues),
    )
  }

  const { choice } = draft
  const teamCount = draft.teams.length
  const fit = choice?.kind === 'preset' ? presetFor(choice.preset, teamCount, names) : undefined
  const presetStages = fit?.fits === true ? fit.stages : undefined
  const defaultThird =
    presetStages?.some((stage) => stage.kind === 'knockout' && stage.thirdPlace) ?? false
  const stages =
    choice === undefined
      ? undefined
      : choice.kind === 'copied'
        ? choice.stages
        : choice.kind === 'custom'
          ? draft.custom
          : presetStages &&
            adjusted(presetStages, {
              thirdPlace: draft.thirdPlace ?? defaultThird,
              twoLegs: draft.twoLegs,
            })
  /* A preset is made to fit; a format built by hand or copied is tested for these teams. */
  const check = useFormatCheck(choice?.kind === 'preset' ? [] : (stages ?? []), teamCount)
  const usable =
    stages !== undefined && stages.length > 0 && (choice?.kind === 'preset' || check.ok)
  const checking =
    choice !== undefined &&
    choice.kind !== 'preset' &&
    check.problem === undefined &&
    check.finishes === undefined
  /* A past championship built by hand: its stages can be taken as they are. */
  const handBuilt =
    draft.copied !== undefined && presetOf(draft.copied.source, names) === undefined
      ? draft.copied.source
      : undefined
  const dates = parsedDates(draft.dates)
  /* Preferring the chosen court, else the group's usual one when it is among them. */
  const play = pickPlay(playsInUse(draft.places, venues), draft.playCourt ?? usual.court?.id, usual)
  const formatName =
    choice === undefined
      ? undefined
      : choice.kind === 'preset'
        ? intl.formatMessage({ id: `preset.${choice.preset}.name` })
        : choice.kind === 'custom'
          ? intl.formatMessage({ id: 'preset.custom.name' })
          : intl.formatMessage({ id: 'create.championship.copied' }, { name: choice.from })

  const missing: Missing[] = []
  if (draft.name.trim().length < 2) missing.push('name')
  if (teamCount < fewestTeams) missing.push('teams')
  /* While a format is being tested it is neither fine nor missing. */
  if (!usable && !checking) missing.push('format')
  if (dates === undefined) missing.push('dates')
  if (draft.matchMinutes === undefined) missing.push('minutes')

  async function create(): Promise<void> {
    const [first] = missing
    if (
      first !== undefined ||
      !usable ||
      dates === undefined ||
      draft.matchMinutes === undefined
    ) {
      setShowError(true)
      go(first === undefined ? 'formato' : stepOf[first])
      return
    }
    const [main] = draft.places
    setSending(true)
    form.setSummaryOpen(false)
    const competitionId = await createChampionship({
      name: draft.name.trim(),
      ...pickedFacts(play),
      groupId: group.id,
      ...(main === undefined
        ? {}
        : {
            venueId: main.venueId,
            /* The main venue's entry is kept only when it narrows its courts. */
            places: draft.places.filter((use) => use !== main || use.courtIds.length > 0),
          }),
      ...(choice?.kind === 'preset' ? { preset: choice.preset } : {}),
      stages,
      ...dates,
      matchMinutes: draft.matchMinutes,
      restMinutes: draft.restMinutes,
      ...(draft.copied === undefined
        ? {}
        : { discipline: draft.copied.discipline, timeZone: draft.copied.timeZone }),
      teams: draft.teams.map((team) => {
        /* A team left unnamed is sent without one: it is called by its place, "Time 2". */
        const name = givenName(team.name)
        return {
          ...(name === undefined ? {} : { name }),
          /* Nor is a colour made up: a team nobody painted stays without one. */
          ...(team.colours === undefined ? {} : { colours: team.colours }),
        }
      }),
      players: draft.players,
    })
    if (competitionId === undefined) {
      setSending(false)
      return
    }
    void navigate({ to: '/app/campeonatos/$competitionId', params: { competitionId } })
  }

  const stepProps = { draft, change, showError }
  const bodies: Record<StepId, ReactNode> = {
    basico: <BasicsStep {...stepProps} sources={sources} onStartFrom={startFrom} />,
    participantes: <PlayersStep {...stepProps} groupId={group.id} />,
    formato: (
      <FormatStep
        draft={draft}
        change={change}
        teams={teamCount}
        names={names}
        stages={usable || checking ? stages : undefined}
        check={check}
        formatName={formatName}
        showError={showError}
        handBuilt={handBuilt}
      />
    ),
    quando: <WhenStep {...stepProps} groupId={group.id} datesOk={dates !== undefined} />,
    regras: <RulesStep {...stepProps} play={play} venues={venues} />,
  }

  function stateOf(id: StepId): Step<StepId>['state'] {
    switch (id) {
      case 'basico':
        return missing.includes('name') || missing.includes('teams') ? 'required' : 'ready'
      case 'participantes':
        /* "Pronto", not the frame's "Personalizado": that word is a format's name here. */
        return draft.players.length > 0 ? 'ready' : 'default'
      case 'formato':
        return missing.includes('format') ? 'required' : 'ready'
      case 'quando':
        return missing.includes('dates') ? 'required' : 'ready'
      case 'regras':
        return missing.includes('minutes') ? 'required' : 'ready'
    }
  }

  const steps: Step<StepId>[] = stepIds.map((id) => ({
    id,
    label: intl.formatMessage({ id: stepById[id].label }),
    icon: stepById[id].icon,
    state: stateOf(id),
    content: bodies[id],
  }))

  const submitLabel = <FormattedMessage id="championship.new.create" />
  const missingText = intl.formatList(
    missing.map((item) => intl.formatMessage({ id: `championship.new.missing.${item}` })),
    { type: 'conjunction' },
  )

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'competitions.create.title' })}
      back={{ to: '/app/grupo/$groupId/campeonatos', params: { groupId: group.id } }}
    >
      <SteppedForm
        form={form}
        steps={steps}
        showError={showError}
        disabled={sending}
        testId="new-championship"
        alert={
          showError && missing.length > 0 ? (
            <p role="alert" className="text-sm text-danger" data-testid="championship-incomplete">
              <FormattedMessage
                id="championship.new.summary.missingList"
                values={{ list: missingText }}
              />
            </p>
          ) : null
        }
        submit={
          /* Never disabled: a press shows what is missing, at the step that asks for it. */
          <Button
            pending={sending}
            data-testid="championship-create"
            onClick={() => {
              void create()
            }}
          >
            {submitLabel}
          </Button>
        }
        summary={{
          title: intl.formatMessage({ id: 'championship.new.summary.title' }),
          content: (
            <Summary
              name={draft.name}
              formatName={formatName}
              stages={usable || checking ? stages : undefined}
              estimate={usable ? estimate(stages, teamCount) : undefined}
              teams={teamCount}
              players={draft.players.length}
              places={draft.places}
              venues={venues}
              play={play}
              dates={dates}
              matchMinutes={draft.matchMinutes}
              restMinutes={draft.restMinutes}
              missing={missing}
              onGo={go}
            />
          ),
          footer: (
            <Button
              fullWidth
              pending={sending}
              onClick={() => {
                void create()
              }}
            >
              {submitLabel}
            </Button>
          ),
        }}
      />
    </Screen>
  )
}
