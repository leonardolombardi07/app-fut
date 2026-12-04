import { type GroupId, type Instant, type PlayerId, type Rating } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Layers } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Meter } from '@/components/ui/meter'
import { useNow } from '@/lib/data'
import { Section } from '../../../-shared/screen'
import { AbilityCard } from '../-shared/abilities/ability-card'
import { type AbilityCard as Card } from '../-shared/abilities/deck'
import { useDiscovered } from '../-shared/abilities/discovered'

/** The person's own calendar day: the card changes at their midnight, not at UTC's. */
function localDay(at: Instant): string {
  const date = new Date(at)
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1)}-${String(date.getDate())}`
}

/**
 * One of the group's held cards, the same for everyone in the group all day.
 * Chosen from the day and the group alone, never from what the viewer has
 * found, so the card does not change under them as they turn it.
 */
function cardOfTheDay(held: readonly Card[], groupId: GroupId, day: string): Card | undefined {
  /* FNV-1a: cheap, and spreads neighbouring days across the deck. */
  let hash = 2166136261
  for (const char of `${groupId}:${day}`) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  }
  return held[(hash >>> 0) % held.length]
}

/**
 * A taste of the abilities deck on the group's home: today's card to turn
 * over, the viewer's collection so far, and the way into the whole deck. It
 * reads only what the home already has; the card's code comes in its own
 * chunk.
 */
export function AbilitiesTeaser({
  groupId,
  viewerId,
  held,
  ratings,
}: {
  groupId: GroupId
  viewerId: PlayerId
  /** The deck's held cards, from the home's own read of the memberships. */
  held: readonly Card[]
  /** From the home's single insights pass. */
  ratings: ReadonlyMap<PlayerId, Rating>
}) {
  const intl = useIntl()
  const { discovered, discover } = useDiscovered(groupId, viewerId)
  const card = cardOfTheDay(held, groupId, localDay(useNow()))
  if (card === undefined) return null
  const total = held.length
  const found = held.filter((one) => discovered.has(one.key)).length
  return (
    <Section title={intl.formatMessage({ id: 'home.abilities.title' })}>
      {/* Its own container: the column it lands in is a third of the home on desktop, all of it on a tablet. */}
      <div className="@container" data-testid="home-abilities">
        <div className="grid grid-cols-1 gap-4 @md:grid-cols-2 @md:items-center">
          <ul className="grid grid-cols-1">
            <AbilityCard
              key={card.key}
              card={card}
              discovered={discovered.has(card.key)}
              onDiscover={(key) => {
                discover([key])
              }}
              ratings={ratings}
              viewerId={viewerId}
              testId="home-ability"
            />
          </ul>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-text-muted">
              <FormattedMessage id="home.abilities.hint" />
            </p>
            <Meter
              label={intl.formatMessage({ id: 'abilities.progress.label' })}
              value={found}
              max={total}
              valueText={intl.formatMessage({ id: 'abilities.progress' }, { found, total })}
            />
            <Link
              to="/app/grupo/$groupId/habilidades"
              params={{ groupId }}
              data-testid="home-abilities-open"
              className={buttonClass({ variant: 'secondary', fullWidth: true })}
            >
              <Layers aria-hidden="true" className="size-5 shrink-0" />
              <FormattedMessage id="home.abilities.open" />
            </Link>
          </div>
        </div>
      </div>
    </Section>
  )
}
