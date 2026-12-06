import {
  formationText,
  type CardColour,
  type GoalEvent,
  type LineupChange,
  type Match,
  type MomentKind,
  type PlayEvent,
  type PlayerId,
  type TeamSheet,
} from '@repo/domain'
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Bandage,
  CircleOff,
  Crosshair,
  Flag,
  Goal,
  Hand,
  LayoutGrid,
  MessageSquare,
  Sparkles,
  Star,
  Timer,
  Volleyball,
  type LucideIcon,
} from 'lucide-react'
import { type ReactNode } from 'react'
import { type IntlShape } from 'react-intl'
import { CardMark } from '@/components/ui/card-mark'
import { cn } from '@/lib/cn'
import { nameOf, type Squad } from '../use-squad'
import { type TeamNamer } from '@/lib/team-label'

/*
 * How each kind of line looks and reads, wherever a match shows it: the
 * timeline, the header's summary, the pickers that log one.
 */

/** What a mark stands for, apart from who and when. */
export type Look =
  | { type: 'goal'; penalty: boolean }
  | { type: 'ownGoal' }
  | { type: 'card'; card: CardColour }
  | { type: 'substitution'; way: 'in' | 'out' | 'both' | 'shape' }
  | { type: 'moment'; kind: MomentKind }

export const momentIcons: Record<MomentKind, LucideIcon> = {
  chance: Crosshair,
  save: Hand,
  woodwork: Goal,
  penaltyMissed: CircleOff,
  foul: Flag,
  injury: Bandage,
  skill: Sparkles,
  highlight: Star,
  comment: MessageSquare,
  time: Timer,
}

const sizes = { sm: 'size-4', base: 'size-5' } as const

/** The icon of a line. Decorative: the words beside it say the same. */
export function LookIcon({ look, size = 'base' }: { look: Look; size?: keyof typeof sizes }) {
  const box = sizes[size]
  switch (look.type) {
    case 'goal':
      return <Volleyball aria-hidden="true" className={cn(box, 'shrink-0')} />
    case 'ownGoal':
      /* The same ball, in the colour that says it went the wrong way. */
      return <Volleyball aria-hidden="true" className={cn(box, 'shrink-0 text-danger')} />
    case 'card':
      return (
        <span aria-hidden="true" className={cn(box, 'flex shrink-0 items-center justify-center')}>
          <CardMark colour={look.card} size={size === 'sm' ? 'sm' : 'base'} />
        </span>
      )
    case 'substitution': {
      if (look.way === 'in') {
        return <ArrowUp aria-hidden="true" className={cn(box, 'shrink-0 text-positive')} />
      }
      if (look.way === 'out') {
        return <ArrowDown aria-hidden="true" className={cn(box, 'shrink-0 text-danger')} />
      }
      if (look.way === 'shape') {
        return <LayoutGrid aria-hidden="true" className={cn(box, 'shrink-0 text-text-muted')} />
      }
      return <ArrowLeftRight aria-hidden="true" className={cn(box, 'shrink-0')} />
    }
    case 'moment': {
      const Icon = momentIcons[look.kind]
      return <Icon aria-hidden="true" className={cn(box, 'shrink-0')} />
    }
  }
}

function wayOf(change: LineupChange): 'in' | 'out' | 'both' | 'shape' {
  switch (change.kind) {
    case 'in':
    case 'join':
      return 'in'
    case 'out':
      return 'out'
    case 'arrange':
      return 'shape'
    case 'swap':
    case 'position':
      return 'both'
  }
}

export function lookOf(event: PlayEvent): Look {
  switch (event.type) {
    case 'goal':
      return { type: 'goal', penalty: event.penalty === true }
    case 'ownGoal':
      return { type: 'ownGoal' }
    case 'card':
      return { type: 'card', card: event.card }
    case 'substitution':
      return {
        type: 'substitution',
        way: wayOf(event.change),
      }
    case 'moment':
      return { type: 'moment', kind: event.kind }
  }
}

/** The look in words, for a screen reader beside an icon or a picker's label. */
export function lookLabel(intl: IntlShape, look: Look): string {
  switch (look.type) {
    case 'goal':
      return intl.formatMessage({ id: look.penalty ? 'event.penaltyGoal' : 'event.goal' })
    case 'ownGoal':
      return intl.formatMessage({ id: 'event.ownGoal' })
    case 'card':
      return intl.formatMessage({ id: 'event.card.named' }, { card: look.card })
    case 'substitution':
      return intl.formatMessage({ id: 'event.sub.way' }, { way: look.way })
    case 'moment':
      return intl.formatMessage({ id: 'event.moment.kind' }, { kind: look.kind })
  }
}

/**
 * A line in words: what happened, and who else took part. `person` draws each
 * name, so a screen can make them links to the player; plain names otherwise.
 */
export function describe(
  intl: IntlShape,
  context: {
    squad: Squad
    match: Pick<Match, 'homeTeamId' | 'awayTeamId'>
    home: TeamSheet
    away: TeamSheet
    /** Words for a side: `useTeamName()`. */
    teamName: TeamNamer
    /** Goals as claims credited them. */
    credited: ReadonlyMap<string, GoalEvent>
  },
  event: PlayEvent,
  person?: (id: PlayerId, name: string) => ReactNode,
): { title: ReactNode; detail: ReactNode } {
  const { squad } = context
  function name(id: PlayerId): ReactNode {
    const plain = nameOf(squad, id)
    return person === undefined ? plain : person(id, plain)
  }
  switch (event.type) {
    case 'goal': {
      const scorerId = context.credited.get(event.id)?.scorerId ?? event.scorerId
      const penalty = event.penalty === true
      return {
        title:
          scorerId === undefined
            ? intl.formatMessage({ id: penalty ? 'event.penaltyGoal' : 'event.goal.unknown' })
            : intl.formatMessage(
                { id: penalty ? 'event.penaltyGoal.by' : 'event.goal.by' },
                { name: name(scorerId) },
              ),
        detail:
          event.assistId === undefined
            ? undefined
            : intl.formatMessage({ id: 'event.assist.by' }, { name: name(event.assistId) }),
      }
    }
    case 'ownGoal': {
      const counts = event.teamId === context.home.id ? context.away : context.home
      return {
        title:
          event.playerId === undefined
            ? intl.formatMessage({ id: 'event.ownGoal' })
            : intl.formatMessage({ id: 'event.ownGoal.by' }, { name: name(event.playerId) }),
        detail: intl.formatMessage({ id: 'event.ownGoal.for' }, { team: context.teamName(counts) }),
      }
    }
    case 'card':
      return {
        title: intl.formatMessage(
          { id: 'event.card.to' },
          { card: event.card, name: name(event.playerId) },
        ),
        detail: undefined,
      }
    case 'substitution':
      return describeChange(
        intl,
        name,
        event.change,
        context.teamName(event.teamId === context.home.id ? context.home : context.away),
      )
    case 'moment': {
      const [first, ...rest] = event.players
      return {
        title:
          first === undefined
            ? intl.formatMessage({ id: 'event.moment.kind' }, { kind: event.kind })
            : intl.formatMessage(
                { id: 'event.moment.by' },
                { kind: event.kind, name: name(first) },
              ),
        detail:
          rest.length === 0
            ? undefined
            : intl.formatMessage(
                { id: 'event.moment.with' },
                { kind: event.kind, names: intl.formatList(rest.map(name)) },
              ),
      }
    }
  }
}

function describeChange(
  intl: IntlShape,
  name: (id: PlayerId) => ReactNode,
  change: LineupChange,
  team: string,
): { title: ReactNode; detail: ReactNode } {
  switch (change.kind) {
    case 'swap':
      return {
        title: intl.formatMessage({ id: 'event.sub.in' }, { name: name(change.inId) }),
        detail: intl.formatMessage({ id: 'event.sub.out' }, { name: name(change.outId) }),
      }
    case 'in':
      return {
        title: intl.formatMessage({ id: 'event.sub.in' }, { name: name(change.inId) }),
        detail: undefined,
      }
    case 'out':
      return {
        title: intl.formatMessage({ id: 'event.sub.out' }, { name: name(change.outId) }),
        detail: undefined,
      }
    case 'position':
      return {
        title: intl.formatMessage(
          { id: 'event.sub.position' },
          { a: name(change.playerId), b: name(change.withId) },
        ),
        detail: undefined,
      }
    case 'arrange':
      return {
        title: intl.formatMessage(
          { id: 'timeline.arrange' },
          { team, formation: formationText(change.formation) },
        ),
        detail: undefined,
      }
    case 'join':
      return {
        title: intl.formatMessage({ id: 'timeline.join' }, { name: name(change.inId) }),
        detail: undefined,
      }
  }
}
