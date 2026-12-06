import {
  isCustomPlaystyle,
  playstyleKey,
  playstyleLimit,
  playstylesFor,
  type AnyPlaystyle,
  type Playstyle,
  type PlaystyleIcon,
  type Position,
} from '@repo/domain'
import {
  Activity,
  ArrowUpFromLine,
  BadgeCheck,
  Ban,
  Banknote,
  Beer,
  Bike,
  Bone,
  Brain,
  BrickWall,
  Briefcase,
  Building2,
  Calculator,
  Clock,
  Crown,
  Drama,
  Eye,
  EyeOff,
  Flame,
  Footprints,
  Gamepad2,
  Ghost,
  Glasses,
  GraduationCap,
  Hand,
  HandHelping,
  Handshake,
  Heart,
  Hospital,
  Megaphone,
  Mic,
  Music,
  Pen,
  Plus,
  Rocket,
  Scale,
  Send,
  Shield,
  Shuffle,
  Signpost,
  Skull,
  Smile,
  Snowflake,
  Sparkles,
  Star,
  Target,
  Ticket,
  Trophy,
  Volleyball,
  Volume2,
  WandSparkles,
  WifiOff,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { useIntl } from 'react-intl'
import { Chip } from '@/components/ui/chip'
import { Tooltip } from '@/components/ui/tooltip'

export const playstyleIcons: Record<Playstyle, LucideIcon> = {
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

/** How each icon a group can pick for its own playstyle is drawn. */
export const customPlaystyleIcons: Record<PlaystyleIcon, LucideIcon> = {
  star: Star,
  sparkles: Sparkles,
  wand: WandSparkles,
  bolt: Zap,
  flame: Flame,
  snowflake: Snowflake,
  rocket: Rocket,
  target: Target,
  ball: Volleyball,
  shield: Shield,
  bricks: BrickWall,
  crown: Crown,
  trophy: Trophy,
  badgeCheck: BadgeCheck,
  brain: Brain,
  graduation: GraduationCap,
  calculator: Calculator,
  scale: Scale,
  shuffle: Shuffle,
  signpost: Signpost,
  eye: Eye,
  eyeOff: EyeOff,
  glasses: Glasses,
  smile: Smile,
  drama: Drama,
  ghost: Ghost,
  skull: Skull,
  heart: Heart,
  handshake: Handshake,
  megaphone: Megaphone,
  mic: Mic,
  volume: Volume2,
  ban: Ban,
  clock: Clock,
  footprints: Footprints,
  bike: Bike,
  bone: Bone,
  hospital: Hospital,
  building: Building2,
  briefcase: Briefcase,
  money: Banknote,
  ticket: Ticket,
  pen: Pen,
  gamepad: Gamepad2,
  wifiOff: WifiOff,
  beer: Beer,
  music: Music,
}

/** The icon of any playstyle: the catalog's own, or the one the group picked. */
export function playstyleIconOf(playstyle: AnyPlaystyle): LucideIcon {
  return isCustomPlaystyle(playstyle)
    ? customPlaystyleIcons[playstyle.icon]
    : playstyleIcons[playstyle]
}

/**
 * Toggle chips: the player's own playstyles first, then the catalog with the
 * position's usual ones ahead. Full means pick one off first. Controlled: the
 * caller decides whether a tap is a live write or part of a person not added
 * yet. With `onCreate`, a last chip opens the form for a playstyle of the
 * group's own.
 */
export function PlaystylePicker({
  position,
  value,
  onChange,
  onCreate,
  testId,
}: {
  position: Position | undefined
  value: readonly AnyPlaystyle[]
  onChange: (next: AnyPlaystyle[]) => void
  onCreate?: () => void
  testId?: string
}) {
  const intl = useIntl()
  const full = value.length >= playstyleLimit
  const custom = value.filter(isCustomPlaystyle)
  return (
    <div className="flex flex-wrap gap-2" data-testid={testId}>
      {custom.map((playstyle) => {
        const Icon = customPlaystyleIcons[playstyle.icon]
        return (
          <Chip
            key={playstyle.id}
            active
            data-testid={`pick-custom-${playstyle.id}`}
            onClick={() => {
              onChange(value.filter((style) => playstyleKey(style) !== playstyleKey(playstyle)))
            }}
          >
            <Icon aria-hidden="true" className="size-4" />
            {playstyle.label}
          </Chip>
        )
      })}
      {playstylesFor(position).map((playstyle) => {
        const on = value.includes(playstyle)
        const Icon = playstyleIcons[playstyle]
        return (
          /* What it means on a mouse's hover; the editor's "?" says the same for touch. */
          <Tooltip
            key={playstyle}
            card={<p>{intl.formatMessage({ id: `playstyle.${playstyle}.about` })}</p>}
          >
            <Chip
              active={on}
              disabled={!on && full}
              data-testid={`pick-${playstyle}`}
              onClick={() => {
                onChange(on ? value.filter((style) => style !== playstyle) : [...value, playstyle])
              }}
            >
              <Icon aria-hidden="true" className="size-4" />
              {intl.formatMessage({ id: `playstyle.${playstyle}` })}
            </Chip>
          </Tooltip>
        )
      })}
      {onCreate === undefined ? null : (
        <Chip active={false} disabled={full} data-testid="pick-create" onClick={onCreate}>
          <Plus aria-hidden="true" className="size-4" />
          {intl.formatMessage({ id: 'playstyles.create' })}
        </Chip>
      )}
    </div>
  )
}
