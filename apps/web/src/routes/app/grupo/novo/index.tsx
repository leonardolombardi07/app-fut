import { ClockTime, GroupName, UsualSlots, type CourtId, type VenueId } from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { createGroup, useVenues } from '@/lib/data'
import { pageHead } from '@/lib/head'
import { NewVenueSheet } from '../../-shared/places/new-venue-sheet'
import { Screen } from '../../-shared/screen'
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
  stepIds,
  type StepId,
  type StepProps,
} from './-index/steps'
import { StepsNav } from './-index/steps-nav'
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
  const navigate = useNavigate()
  const venues = useVenues()
  const top = useRef<HTMLDivElement>(null)

  const [draft, setDraft] = useState<GroupDraft>(blankDraft)
  const [step, setStep] = useState<StepId>('basico')
  const [showError, setShowError] = useState(false)
  const [sending, setSending] = useState(false)
  const [newVenueFor, setNewVenueFor] = useState<NewVenueFor>()
  const [summaryOpen, setSummaryOpen] = useState(false)

  const named = GroupName.safeParse(draft.name)
  const name = named.success ? named.data : undefined
  const slots = UsualSlots.safeParse(draft.days)
  const ready = name !== undefined && slots.success
  const shownName = draft.name.trim() || intl.formatMessage({ id: 'newGroup.namePlaceholder' })
  const index = stepIds.indexOf(step)
  const previous = stepIds[index - 1]
  const next = stepIds[index + 1]

  function go(target: StepId): void {
    setStep(target)
    setSummaryOpen(false)
    /* A new step starts at its top, not where the last one was scrolled to. */
    const box = top.current
    if (box !== null && box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: 'start' })
  }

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
    setSummaryOpen(false)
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
          days: [placed(dayAt(venueId, undefined, current.days.at(-1)), { venueId, courtId })],
        }
      }
      return {
        ...current,
        days: current.days.map((day) =>
          day.id === target.id ? placed(day, { venueId, courtId }) : day,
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

  /* Forward from an optional step says whether it was set: "Pular" while it is as it comes. */
  const touched = step === 'basico' || partSet(draft, step)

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
      <div
        ref={top}
        className="grid scroll-mt-4 grid-cols-1 gap-6 @4xl/screen:grid-cols-4 @4xl/screen:items-start @4xl/screen:gap-8 @6xl/screen:grid-cols-12"
      >
        {/*
         * Beside the form where there is room: the steps, and the summary until it
         * has a column of its own. Kept in view only then: with the summary under
         * them it may be taller than the window.
         */}
        <div className="hidden @4xl/screen:flex @4xl/screen:flex-col @4xl/screen:gap-6 @6xl/screen:sticky @6xl/screen:top-4 @6xl/screen:col-span-3">
          <StepsNav
            layout="column"
            draft={draft}
            current={step}
            ready={ready}
            showError={showError}
            onGo={go}
          />
          <Card className="@6xl/screen:hidden">{summary}</Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4 @4xl/screen:col-span-3 @6xl/screen:col-span-6">
          {/* On a phone: where the person is, every step a tap away, and the summary on demand. */}
          <div className="flex flex-col gap-3 @4xl/screen:hidden">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <p className="text-sm font-semibold text-text-muted" data-testid="new-group-progress">
                <FormattedMessage
                  id="newGroup.step.of"
                  values={{ step: index + 1, count: stepIds.length }}
                />
              </p>
              <Button
                variant="ghost"
                size="sm"
                className="pointer-coarse:min-h-11"
                data-testid="new-group-summary-open"
                onClick={() => {
                  setSummaryOpen(true)
                }}
              >
                <FormattedMessage id="newGroup.summary.open" />
              </Button>
            </div>
            <div className="flex gap-1" aria-hidden="true">
              {stepIds.map((id, at) => (
                <span
                  key={id}
                  className={cn('h-1 flex-1 rounded-full', at <= index ? 'bg-action' : 'bg-border')}
                />
              ))}
            </div>
            <StepsNav
              layout="row"
              draft={draft}
              current={step}
              ready={ready}
              showError={showError}
              onGo={go}
            />
          </div>

          {/* All mounted, one shown: a step left keeps what was typed in it, the picture's preview too. */}
          {stepIds.map((id) => (
            <div key={id} hidden={id !== step} data-testid={`new-group-panel-${id}`}>
              {bodies[id]}
            </div>
          ))}

          {/* Always within reach: over the phone's bar, and at the foot of the window from there up. */}
          <div className="bottom-over-nav sticky z-10 flex flex-col gap-2 rounded-2xl border border-border bg-surface p-3">
            {showError && !ready ? (
              <p role="alert" className="text-sm text-danger" data-testid="group-incomplete">
                <FormattedMessage id="newGroup.incomplete" />
              </p>
            ) : null}
            <div className="flex items-center gap-2">
              {previous === undefined ? null : (
                <IconButton
                  label={intl.formatMessage({ id: 'newGroup.back' })}
                  disabled={sending}
                  data-testid="new-group-back"
                  onClick={() => {
                    go(previous)
                  }}
                >
                  <ArrowLeft aria-hidden="true" className="size-5" />
                </IconButton>
              )}
              {next === undefined ? null : (
                <Button
                  variant={touched ? 'secondary' : 'ghost'}
                  disabled={sending}
                  data-testid="new-group-next"
                  onClick={() => {
                    go(next)
                  }}
                >
                  <FormattedMessage
                    id={
                      step === 'basico'
                        ? 'newGroup.more'
                        : touched
                          ? 'newGroup.next'
                          : 'newGroup.skip'
                    }
                  />
                </Button>
              )}
              <Button
                className="ml-auto"
                pending={sending}
                data-testid="group-submit"
                onClick={() => {
                  void create()
                }}
              >
                <FormattedMessage id="newGroup.submit" />
              </Button>
            </div>
          </div>
        </div>

        <aside className="hidden @6xl/screen:sticky @6xl/screen:top-4 @6xl/screen:col-span-3 @6xl/screen:block">
          <Card>{summary}</Card>
        </aside>
      </div>

      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={summaryOpen}
        onOpenChange={setSummaryOpen}
        title={intl.formatMessage({ id: 'newGroup.summary.title' })}
        testId="new-group-summary-sheet"
        footer={
          <Button
            fullWidth
            pending={sending}
            onClick={() => {
              void create()
            }}
          >
            <FormattedMessage id="newGroup.submit" />
          </Button>
        }
      >
        {summary}
      </Sheet>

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
