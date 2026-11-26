import {
  playstyleLimit,
  playstylesFor,
  type Membership,
  type Player,
  type Playstyle,
} from '@repo/domain'
import {
  Activity,
  ArrowUpFromLine,
  BrickWall,
  Footprints,
  Hand,
  HandHelping,
  Rocket,
  Send,
  Shield,
  Sparkles,
  Target,
  WandSparkles,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { setPlaystyles } from '@/lib/data'
import { Section } from '../screen'

const icons: Record<Playstyle, LucideIcon> = {
  maestro: WandSparkles,
  finisher: Target,
  provider: HandHelping,
  trickster: Sparkles,
  rocket: Rocket,
  cannon: Zap,
  longPasser: Send,
  engine: Activity,
  wall: BrickWall,
  sheriff: Shield,
  aerial: ArrowUpFromLine,
  shotStopper: Hand,
  sweeperKeeper: Footprints,
}

function PlaystyleCard({ playstyle }: { playstyle: Playstyle }) {
  const Icon = icons[playstyle]
  return (
    <li>
      <Card className="flex h-full gap-4" data-testid={`playstyle-${playstyle}`}>
        <Icon aria-hidden="true" className="size-8 shrink-0 text-action" />
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-lg font-semibold">
            <FormattedMessage id={`playstyle.${playstyle}`} />
          </h3>
          <p className="text-text-muted">
            <FormattedMessage id={`playstyle.${playstyle}.about`} />
          </p>
        </div>
      </Card>
    </li>
  )
}

/** Toggle chips, the position's usual playstyles first. Full means pick one off first. */
function Picker({ membership, player }: { membership: Membership; player: Player }) {
  const intl = useIntl()
  const chosen = membership.playstyles ?? []
  const full = chosen.length >= playstyleLimit
  return (
    <Card className="flex flex-col gap-3" data-testid="playstyles-picker">
      <p className="text-sm text-text-muted">
        <FormattedMessage
          id={full ? 'playstyles.full' : 'playstyles.editHint'}
          values={{ limit: playstyleLimit }}
        />
      </p>
      <div className="flex flex-wrap gap-2">
        {playstylesFor(player.position).map((playstyle) => {
          const on = chosen.includes(playstyle)
          const Icon = icons[playstyle]
          return (
            <Chip
              key={playstyle}
              active={on}
              disabled={!on && full}
              data-testid={`pick-${playstyle}`}
              onClick={() => {
                void setPlaystyles({
                  membershipId: membership.id,
                  playstyles: on
                    ? chosen.filter((style) => style !== playstyle)
                    : [...chosen, playstyle],
                })
              }}
            >
              <Icon aria-hidden="true" className="size-4" />
              {intl.formatMessage({ id: `playstyle.${playstyle}` })}
            </Chip>
          )
        })}
      </div>
    </Card>
  )
}

/** What the player is known for here. Organizers mark them; nothing is computed from them. */
export function PlaystylesTab({
  membership,
  player,
  canEdit,
}: {
  membership: Membership | undefined
  player: Player
  canEdit: boolean
}) {
  const intl = useIntl()
  const chosen = membership?.playstyles ?? []
  const shown = (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-sm text-text-muted">
        <FormattedMessage id="playstyles.hint" />
      </p>
      {chosen.length === 0 ? (
        <EmptyState title={intl.formatMessage({ id: 'playstyles.empty' })} />
      ) : (
        <ul className="grid grid-cols-1 gap-4 @2xl:grid-cols-2" data-testid="playstyles">
          {chosen.map((playstyle) => (
            <PlaystyleCard key={playstyle} playstyle={playstyle} />
          ))}
        </ul>
      )}
    </div>
  )
  if (!canEdit || !membership) return shown
  return (
    <div className="grid grid-cols-1 items-start gap-6 @4xl:grid-cols-3">
      <div className="min-w-0 @4xl:col-span-2">{shown}</div>
      <Section title={intl.formatMessage({ id: 'playstyles.edit' })}>
        <Picker membership={membership} player={player} />
      </Section>
    </div>
  )
}
