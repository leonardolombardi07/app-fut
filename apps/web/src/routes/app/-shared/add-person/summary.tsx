import { type MemberRole, type Position } from '@repo/domain'
import { type LucideIcon } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'

export type PersonStepId = 'existing' | 'basic' | 'attributes' | 'playstyles' | 'details'

/**
 * Who is being added, part by part, as it is filled. Each part opens its step;
 * a part left alone says so, so leaving it is never a gap.
 */
export function PersonSummary({
  name,
  fullName,
  initials,
  photo,
  role,
  position,
  overall,
  playstyles,
  details,
  showError,
  steps,
  onGo,
}: {
  /** What the group will call them, or `undefined` while no name is typed. */
  name: string | undefined
  /** Shown under the name when it says more than it. */
  fullName: string | undefined
  initials: string
  photo: string | undefined
  role: MemberRole | undefined
  position: Position | undefined
  /** `undefined` where the viewer does not rate players: the step is not theirs. */
  overall: number | null | undefined
  playstyles: number | undefined
  details: number
  showError: boolean
  /** The icon and the label of each step this viewer has. */
  steps: Partial<Record<PersonStepId, { label: string; icon: LucideIcon }>>
  onGo: (step: PersonStepId) => void
}) {
  const format = useFormat()
  const missingRole = role === undefined
  return (
    <div className="flex min-w-0 flex-col gap-3 text-sm" data-testid="person-summary">
      <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="create.player.summary" />
      </h2>
      <button
        type="button"
        className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-muted"
        data-testid="person-summary-who"
        onClick={() => {
          onGo('basic')
        }}
      >
        <Avatar initials={initials} src={photo} />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block truncate text-base font-semibold',
              name === undefined && showError && 'text-danger',
            )}
          >
            {name ?? <FormattedMessage id="create.player.summary.unnamed" />}
          </span>
          {fullName === undefined || fullName === name ? null : (
            <span className="block truncate text-text-muted">{fullName}</span>
          )}
        </span>
      </button>
      <ul className="flex flex-col">
        <Row step="basic" steps={steps} onGo={onGo} missing={missingRole && showError}>
          <span className={cn('block', missingRole && showError && 'text-danger')}>
            {missingRole ? (
              <FormattedMessage id="create.player.summary.missing" />
            ) : (
              <FormattedMessage id={`member.role.${role}`} />
            )}
          </span>
          <span className="block text-text-muted">
            <FormattedMessage id={`position.${position ?? 'none'}`} />
          </span>
        </Row>
        {overall === undefined ? null : (
          <Row step="attributes" steps={steps} onGo={onGo}>
            <span className="block text-text-muted tabular-nums">
              <FormattedMessage
                id="create.player.summary.overall"
                values={{ score: format.score(overall) }}
              />
            </span>
          </Row>
        )}
        {playstyles === undefined ? null : (
          <Row step="playstyles" steps={steps} onGo={onGo}>
            <span className="block text-text-muted">
              <FormattedMessage
                id="create.player.summary.playstyles"
                values={{ count: playstyles }}
              />
            </span>
          </Row>
        )}
        <Row step="details" steps={steps} onGo={onGo}>
          <span className="block text-text-muted">
            <FormattedMessage id="create.player.summary.details" values={{ count: details }} />
          </span>
        </Row>
      </ul>
    </div>
  )
}

function Row({
  step,
  steps,
  onGo,
  missing = false,
  children,
}: {
  step: PersonStepId
  steps: Partial<Record<PersonStepId, { label: string; icon: LucideIcon }>>
  onGo: (step: PersonStepId) => void
  missing?: boolean
  children: ReactNode
}) {
  const shown = steps[step]
  if (shown === undefined) return null
  const Icon = shown.icon
  return (
    <li>
      <button
        type="button"
        className="flex min-h-11 w-full min-w-0 items-start gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-muted"
        data-testid={`person-summary-${step}`}
        onClick={() => {
          onGo(step)
        }}
      >
        <Icon
          aria-hidden="true"
          className={cn('mt-0.5 size-4 shrink-0', missing ? 'text-danger' : 'text-text-muted')}
        />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{shown.label}</span>
          {children}
        </span>
      </button>
    </li>
  )
}
