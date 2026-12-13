import { ClockTime, GroupName, UsualSlots, type CourtId, type VenueId } from '@repo/domain'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { createGroup, useMayFoundGroup, useVenuesById } from '@/lib/data'
import { pageHead } from '@/lib/head'
import { NewVenueSheet } from '../../-shared/places/new-venue-sheet'
import { Screen } from '../../-shared/screen'
import { Block } from '../../-shared/screen-skeleton'
import { SteppedForm, useSteppedForm, type Step } from '../../-shared/stepped-form/stepped-form'
import { blankDraft, dayAt, partSet, placed, type DayDraft, type GroupDraft } from './-index/draft'
import { sendExtras } from './-index/send-extras'
import {
  AccessStep,
  BasicsStep,
  DaysStep,
  FeesStep,
  LookStep,
  OrganizersStep,
  RotationStep,
  stepById,
  stepIds,
  type StepId,
  type StepProps,
} from './-index/steps'
import { GroupSummary } from './-index/summary'

export const Route = createFileRoute('/app/grupo/novo/')({
  head: () => pageHead({ title: 'meta.group.create.title' }),
  component: NewGroupScreen,
})

/** Which day the new-venue sheet is for; none: it starts the first day. */
type NewVenueFor = { day: DayDraft | undefined }

/**
 * A name and where and when the group plays are enough: "Criar grupo" works
 * from the first step. Every other part of the group (the tabs of its Sobre,
 * but the caixa, which starts empty) is a step the person may open, skip or
 * come back to; what is left alone is what any new group gets, and stays to
 * be set in its Sobre. A form that creates something, so it submits (no live
 * edits until the group exists).
 */
function NewGroupScreen() {
  const intl = useIntl()
  const mayFound = useMayFoundGroup()
  if (mayFound === true) return <NewGroupForm />
  return (
    <Screen
      title={intl.formatMessage({ id: 'newGroup.title' })}
      back={{ to: '/app/voce' }}
      width="form"
    >
      {mayFound === undefined ? (
        <Block className="h-40" />
      ) : (
        /* By invitation for now (C27.13): a bookmarked form would only lead to a refusal. */
        <div data-testid="new-group-not-offered">
          <EmptyState
            title={intl.formatMessage({ id: 'newGroup.notOffered.title' })}
            description={intl.formatMessage({ id: 'newGroup.notOffered.description' })}
            action={
              <Link to="/app/descobrir" className={buttonClass({ variant: 'secondary' })}>
                <FormattedMessage id="home.noGroup.discover" />
              </Link>
            }
          />
        </div>
      )}
    </Screen>
  )
}

function NewGroupForm() {
  const intl = useIntl()
  const navigate = useNavigate()
  const form = useSteppedForm<StepId>('basico')
  const { go } = form

  const [draft, setDraft] = useState<GroupDraft>(blankDraft)
  const venues = useVenuesById(draft.days.map((day) => day.venueId))
  const [showError, setShowError] = useState(false)
  const [sending, setSending] = useState(false)
  const [newVenueFor, setNewVenueFor] = useState<NewVenueFor>()

  const named = GroupName.safeParse(draft.name)
  const name = named.success ? named.data : undefined
  const slots = UsualSlots.safeParse(draft.days)
  const ready = name !== undefined && slots.success
  const shownName = draft.name.trim() || intl.formatMessage({ id: 'newGroup.namePlaceholder' })

  async function create(): Promise<void> {
    if (name === undefined || !slots.success) {
      setShowError(true)
      /* To the step with the problem: the first unless only a later day's time is off. */
      const [main] = draft.days
      const mainOk = main !== undefined && ClockTime.safeParse(main.startTime).success
      go(name === undefined || !mainOk ? 'basico' : 'dias')
      return
    }
    setSending(true)
    form.setSummaryOpen(false)
    const groupId = await createGroup({
      name,
      ...(draft.icon === null ? {} : { icon: draft.icon }),
      ...(draft.colour === null ? {} : { colour: draft.colour }),
      dropInFee: draft.dropInFee,
      monthlyFee: draft.monthlyFee,
      slots: slots.data,
    })
    if (groupId === undefined) {
      setSending(false)
      return
    }
    const [failed] = await sendExtras(groupId, draft)
    /* What did not go through waits in its tab of the Sobre, already reported. */
    if (failed === undefined) {
      void navigate({ to: '/app/grupo/$groupId', params: { groupId } })
    } else {
      void navigate({
        to: '/app/grupo/$groupId/sobre',
        params: { groupId },
        search: { aba: failed },
      })
    }
  }

  function venueCreated(venueId: VenueId, courtId: CourtId): void {
    const target = newVenueFor?.day
    setNewVenueFor(undefined)
    setDraft((current) => {
      if (target === undefined) {
        /* The venue was put in the app a moment ago: its court comes from the sheet. */
        return {
          ...current,
          days: [
            placed(dayAt(venueId, undefined, current.days.at(-1)), { venueId, courtId }, undefined),
          ],
        }
      }
      return {
        ...current,
        days: current.days.map((day) =>
          day.id === target.id ? placed(day, { venueId, courtId }, day.playersPerTeam) : day,
        ),
      }
    })
  }

  const stepProps: StepProps = {
    draft,
    onChange: setDraft,
    venues,
    showError,
    disabled: sending,
    onNewVenue: (day) => {
      setNewVenueFor({ day })
    },
    onGo: go,
  }

  const bodies: Record<StepId, ReactNode> = {
    basico: <BasicsStep {...stepProps} named={name} />,
    dias: <DaysStep {...stepProps} />,
    rodizio: <RotationStep {...stepProps} />,
    organizadores: <OrganizersStep {...stepProps} />,
    valores: <FeesStep {...stepProps} />,
    visual: <LookStep {...stepProps} shownName={shownName} />,
    autorizacoes: <AccessStep {...stepProps} />,
  }

  const summary = (
    <GroupSummary
      draft={draft}
      venues={venues}
      shownName={shownName}
      named={name !== undefined}
      onGo={go}
    />
  )

  const steps: Step<StepId>[] = stepIds.map((id) => ({
    id,
    label: intl.formatMessage({ id: stepById[id].label }),
    icon: stepById[id].icon,
    /* The first step is what a group needs; the others are left as they come or set. */
    state:
      id === 'basico' ? (ready ? 'ready' : 'required') : partSet(draft, id) ? 'set' : 'default',
    ...(id === 'basico' ? { forward: intl.formatMessage({ id: 'newGroup.more' }) } : {}),
    content: bodies[id],
  }))

  return (
    <Screen
      title={intl.formatMessage({ id: 'newGroup.title' })}
      /* The header shows the group as it will look, as it is being made. */
      group={{
        name: shownName,
        ...(draft.icon === null ? {} : { icon: draft.icon }),
        ...(draft.colour === null ? {} : { colour: draft.colour }),
      }}
      back={{ to: '/app/voce' }}
    >
      <SteppedForm
        form={form}
        steps={steps}
        showError={showError}
        disabled={sending}
        testId="new-group"
        alert={
          showError && !ready ? (
            <p role="alert" className="text-sm text-danger" data-testid="group-incomplete">
              <FormattedMessage id="newGroup.incomplete" />
            </p>
          ) : null
        }
        submit={
          <Button
            pending={sending}
            data-testid="group-submit"
            onClick={() => {
              void create()
            }}
          >
            <FormattedMessage id="newGroup.submit" />
          </Button>
        }
        summary={{
          title: intl.formatMessage({ id: 'newGroup.summary.title' }),
          content: summary,
          footer: (
            <Button
              fullWidth
              pending={sending}
              onClick={() => {
                void create()
              }}
            >
              <FormattedMessage id="newGroup.submit" />
            </Button>
          ),
        }}
      />

      <NewVenueSheet
        open={newVenueFor !== undefined}
        onOpenChange={(open) => {
          if (!open) setNewVenueFor(undefined)
        }}
        near={newVenueFor?.day?.venueId ?? draft.days[0]?.venueId}
        onCreated={venueCreated}
      />
    </Screen>
  )
}
