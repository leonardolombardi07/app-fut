import { courtPlayedOn, courtTeamSize, fullName, type Venue } from '@repo/domain'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { aboutTabById } from '../../../-shared/about-tabs'
import { activeToggles } from '../../-shared/entry-policy-fields'
import { partSet, type GroupDraft } from './draft'
import { stepById, type StepId } from './steps'

/**
 * Who the group will be, part by part, as it is being set. Each part opens its
 * step; a part left alone says what the group gets anyway, so skipping is
 * never a gap.
 */
export function GroupSummary({
  draft,
  venues,
  shownName,
  named,
  onGo,
}: {
  draft: GroupDraft
  venues: readonly Venue[]
  shownName: string
  named: boolean
  onGo: (step: StepId) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const [main] = draft.days
  const rules = activeToggles(draft.entryPolicy).size
  const organizers = [
    intl.formatMessage({ id: 'newGroup.organizers.you' }),
    ...draft.organizers.map((organizer) => fullName(organizer)),
  ]

  return (
    <div className="flex min-w-0 flex-col gap-1 text-sm" data-testid="new-group-summary">
      <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="newGroup.summary.title" />
      </h2>
      <ul className="flex flex-col">
        <Row step="basico" onGo={onGo} missing={!named || main === undefined}>
          <span className={cn('block truncate font-semibold', !named && 'text-danger')}>
            {named ? shownName : <FormattedMessage id="newGroup.summary.unnamed" />}
          </span>
          {main === undefined ? (
            <span className="block text-danger">
              <FormattedMessage id="newGroup.summary.noPlace" />
            </span>
          ) : null}
        </Row>
        <Row step="dias" onGo={onGo} set={partSet(draft, 'dias')}>
          {draft.days.length === 0 ? (
            <span className="block text-text-muted">
              <FormattedMessage id="newGroup.summary.noPlace" />
            </span>
          ) : (
            draft.days.map((day) => {
              const venue = venues.find((row) => row.id === day.venueId)
              const court = courtPlayedOn([day], venues)
              const size =
                day.playersPerTeam ?? (court === undefined ? undefined : courtTeamSize(court))
              return (
                <span key={day.id} className="block truncate">
                  <FormattedMessage
                    id="group.slot.when"
                    values={{
                      weekday: intl.formatMessage({ id: `weekday.${day.weekday}` }),
                      time: day.startTime,
                    }}
                  />
                  {dot}
                  {format.duration(day.durationMinutes)}
                  {size === undefined ? null : (
                    <>
                      {dot}
                      <FormattedMessage id="newGroup.summary.size" values={{ size }} />
                    </>
                  )}
                  {venue === undefined ? null : (
                    <span className="block truncate text-text-muted">{venue.name}</span>
                  )}
                </span>
              )
            })
          )}
        </Row>
        <Row step="rodizio" onGo={onGo} set={partSet(draft, 'rodizio')}>
          <span className="block truncate">
            <FormattedMessage id={`rotation.rule.${draft.rotation.rule}`} />
          </span>
          {draft.rotation.goalLimit === undefined ? null : (
            <span className="block truncate text-text-muted">
              <FormattedMessage
                id="rotation.goalLimit.summary"
                values={{
                  goals: draft.rotation.goalLimit.goals,
                  first: draft.rotation.goalLimit.first ?? 'same',
                }}
              />
            </span>
          )}
        </Row>
        <Row step="organizadores" onGo={onGo} set={partSet(draft, 'organizadores')}>
          <span className="block">{intl.formatList(organizers, { type: 'conjunction' })}</span>
        </Row>
        <Row step="valores" onGo={onGo} set={partSet(draft, 'valores')}>
          <span className="block truncate">
            <FormattedMessage id="settings.fees.monthly" />
            {dot}
            <span className="tabular-nums">{format.money(draft.monthlyFee)}</span>
          </span>
          <span className="block truncate">
            <FormattedMessage id="settings.fees.dropIn" />
            {dot}
            <span className="tabular-nums">{format.money(draft.dropInFee)}</span>
          </span>
        </Row>
        <Row step="visual" onGo={onGo} set={partSet(draft, 'visual')}>
          <span className="block truncate">
            {draft.shortName === undefined ? null : (
              <>
                {draft.shortName}
                {dot}
              </>
            )}
            <FormattedMessage
              id={
                draft.picture !== undefined
                  ? 'newGroup.summary.look.picture'
                  : draft.icon !== null
                    ? 'newGroup.summary.look.icon'
                    : 'newGroup.summary.look.initial'
              }
            />
            {draft.colour === null ? null : (
              <>
                {dot}
                <FormattedMessage id="newGroup.summary.look.colour" />
              </>
            )}
          </span>
        </Row>
        <Row step="autorizacoes" onGo={onGo} set={partSet(draft, 'autorizacoes')}>
          <span className="block">
            {rules === 0 ? (
              <FormattedMessage id="newGroup.summary.access.open" />
            ) : (
              <FormattedMessage id="newGroup.summary.access.rules" values={{ count: rules }} />
            )}
          </span>
          {draft.invite === undefined ? null : (
            <span className="block">
              <FormattedMessage id="newGroup.summary.access.invite" />
            </span>
          )}
        </Row>
        {/* The caixa has nothing to set before there is a group: said, not left out silently. */}
        <li className="flex min-w-0 items-start gap-3 px-2 py-2" data-testid="new-group-ledger">
          <LedgerIcon />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              <FormattedMessage id={aboutTabById.caixa.label} />
            </span>
            <span className="block text-text-muted">
              <FormattedMessage id="newGroup.summary.ledger" />
            </span>
          </span>
        </li>
      </ul>
    </div>
  )
}

function LedgerIcon() {
  const Icon = aboutTabById.caixa.icon
  return <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-text-muted" />
}

function Row({
  step,
  onGo,
  set,
  missing = false,
  children,
}: {
  step: StepId
  onGo: (step: StepId) => void
  /** Absent on the first step, which is never a default. */
  set?: boolean
  missing?: boolean
  children: ReactNode
}) {
  const { label, icon: Icon } = stepById[step]
  return (
    <li>
      <button
        type="button"
        className="flex min-h-11 w-full min-w-0 items-start gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-muted"
        data-testid={`new-group-summary-${step}`}
        onClick={() => {
          onGo(step)
        }}
      >
        <Icon
          aria-hidden="true"
          className={cn('mt-0.5 size-4 shrink-0', missing ? 'text-danger' : 'text-text-muted')}
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="font-semibold">
              <FormattedMessage id={label} />
            </span>
            {set === undefined ? null : (
              <span className="shrink-0 text-xs text-text-muted">
                <FormattedMessage id={set ? 'newGroup.step.set' : 'newGroup.step.default'} />
              </span>
            )}
          </span>
          {children}
        </span>
      </button>
    </li>
  )
}
