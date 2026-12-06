import { maxShootoutKicks, type ShootoutStyle, type Side, type TeamSheet } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { TeamBadge, teamSurface } from '@/components/ui/team-badge'
import { TeamPaint } from '@/components/ui/team-paint'
import { teamPicture } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useTeamName } from '@/lib/team-label'

/** The usual lengths of a shoot-out: three in a pelada, five in a championship. */
const lengths = [3, maxShootoutKicks] as const

/**
 * Before the first kick: best of how many, penalty or running (society
 * only), and who kicks first, which starts it. Kept on the screen until that
 * last tap, so nothing is written by looking.
 */
export function ShootoutSetup({
  teams,
  bestOf: initialBestOf,
  kickStyle: initialStyle,
  society,
  onStart,
  onBack,
}: {
  teams: Record<Side, TeamSheet>
  bestOf: number
  kickStyle: ShootoutStyle
  /** The game format is society: the running kind is offered. */
  society: boolean
  onStart: (choice: { bestOf: number; style: ShootoutStyle; first: Side }) => void
  onBack?: (() => void) | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const [bestOf, setBestOf] = useState(initialBestOf)
  const [style, setStyle] = useState(initialStyle)
  const title = intl.formatMessage({ id: 'decider.option.shootout' }, { style })
  return (
    <section
      aria-label={title}
      className="@container flex flex-col gap-4"
      data-testid="shootout-setup"
    >
      <div className="flex items-center gap-1">
        <h3 className="font-display text-3xl leading-none uppercase">{title}</h3>
        <FieldHelp label={title} help={intl.formatMessage({ id: 'shootout.setup.help' })} />
      </div>
      <div className="grid grid-cols-1 gap-4 @md:grid-cols-2">
        <Segmented
          label={intl.formatMessage({ id: 'shootout.setup.bestOf' })}
          value={String(bestOf)}
          onValueChange={(value) => {
            setBestOf(Number(value))
          }}
          options={lengths.map((count) => ({ value: String(count), label: String(count) }))}
        />
        {society ? (
          <Segmented
            label={intl.formatMessage({ id: 'shootout.setup.style' })}
            value={style}
            onValueChange={setStyle}
            options={[
              {
                value: 'penalty',
                label: intl.formatMessage({ id: 'deciderFields.style.penalty' }),
              },
              {
                value: 'running',
                label: intl.formatMessage({ id: 'deciderFields.style.running' }),
              },
            ]}
          />
        ) : null}
      </div>
      <p className="font-semibold">
        <FormattedMessage id="shootout.setup.first" />
      </p>
      <div className="grid grid-cols-2 gap-3">
        {(['home', 'away'] as const).map((side) => {
          const team = teams[side]
          const name = teamName(team)
          return (
            <TeamPaint key={side} colours={team.colours}>
              <button
                type="button"
                data-testid={`shootout-first-${side}`}
                className={cn(
                  'flex min-h-16 min-w-0 items-center justify-center gap-2 rounded-3xl border-2 border-text px-2 font-display text-2xl uppercase transition-transform active:scale-95',
                  teamSurface,
                )}
                onClick={() => {
                  onStart({ bestOf, style, first: side })
                }}
              >
                <TeamBadge
                  colours={team.colours}
                  picture={teamPicture(team)}
                  name={name}
                  size="sm"
                />
                <span className="min-w-0 truncate">{name}</span>
              </button>
            </TeamPaint>
          )
        })}
      </div>
      {onBack ? (
        <Button
          variant="ghost"
          className="self-start"
          data-testid="shootout-setup-back"
          onClick={onBack}
        >
          <FormattedMessage id="shootout.setup.back" />
        </Button>
      ) : null}
    </section>
  )
}
