import { type GroupId, type PlayerId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { createFileRoute } from '@tanstack/react-router'
import { Dices, RotateCcw } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { StageCard } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { Meter } from '@/components/ui/meter'
import {
  useGroup,
  useGroupInsights,
  useMemberships,
  usePlayers,
  useStanding,
  useViewer,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { pageHead } from '@/lib/head'
import { space } from '@/lib/punctuation'
import { NotFound } from '../../../-shared/not-found'
import { reveal } from '../../../-shared/reveal'
import { Screen, Section } from '../../../-shared/screen'
import { AbilityCard, FaceDown } from '../-shared/abilities/ability-card'
import { deckOf, drawFrom, type AbilityCard as Card } from '../-shared/abilities/deck'
import { useDiscovered } from '../-shared/abilities/discovered'
import { Quiz } from './-index/quiz'
import { WhoHas } from './-index/who-has'

/*
 * The group's abilities as a game: a deck of cards that turn over to show who
 * has each, a hand of three to deal, a guessing game and a collection to
 * complete. It only reads the memberships; what the viewer has turned over is
 * kept on their device.
 */
export const Route = createFileRoute('/app/grupo/$groupId/habilidades/')({
  head: () => pageHead({ title: 'meta.group.abilities.title' }),
  component: AbilitiesScreen,
})

function AbilitiesScreen() {
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  /* Playstyles are the group's view of its members. */
  return standing === 'outsider' ? (
    <NotFound />
  ) : (
    <Abilities groupId={groupId} viewerId={viewer.playerId} />
  )
}

/* Dealt at a time, as in the reference: three cards to turn over. */
const handSize = 3

type Filter = 'all' | 'hidden' | 'found' | 'open'

const filters: readonly { value: Filter; label: MessageKey }[] = [
  { value: 'all', label: 'abilities.filter.all' },
  { value: 'hidden', label: 'abilities.filter.hidden' },
  { value: 'found', label: 'abilities.filter.found' },
  { value: 'open', label: 'abilities.filter.open' },
]

function shows(filter: Filter, card: Card, discovered: ReadonlySet<string>): boolean {
  if (filter === 'all') return true
  if (filter === 'open') return card.rarity === 'open'
  if (card.rarity === 'open') return false
  return discovered.has(card.key) === (filter === 'found')
}

/** What is in the viewer's hand: the cards dealt, and which deal it is so each starts face down. */
type Hand = { deal: number; keys: readonly string[] }

function Abilities({ groupId, viewerId }: { groupId: GroupId; viewerId: PlayerId }) {
  const intl = useIntl()
  const group = useGroup(groupId)
  const insights = useGroupInsights(groupId)
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  const deck = useMemo(() => deckOf(memberships, players), [memberships, players])
  const members = useMemo(
    /* The game's faces, minors left out as in the deck. */
    () =>
      memberships.flatMap((membership) => {
        const player = players.get(membership.playerId)
        return player === undefined || player.ageBand === 'teen' ? [] : [player]
      }),
    [memberships, players],
  )
  const collection = useDiscovered(groupId, viewerId)
  const { discovered } = collection
  const [hand, setHand] = useState<Hand>({ deal: 0, keys: [] })
  /* Filtered against the collection as it was when the chip was pressed: a card turned under "A descobrir" stays until the filter is chosen again. */
  const [filter, setFilter] = useState<{ value: Filter; base: ReadonlySet<string> }>({
    value: 'all',
    base: discovered,
  })
  const [restarted, setRestarted] = useState(false)
  const handRef = useRef<HTMLDivElement>(null)

  const total = deck.held.length
  const found = deck.held.filter((card) => discovered.has(card.key)).length
  const complete = total > 0 && found === total
  const byKey = new Map(deck.cards.map((card) => [card.key, card]))
  const dealt = hand.keys.flatMap((key) => byKey.get(key) ?? [])
  const shown = deck.cards.filter((card) => shows(filter.value, card, filter.base))

  function discover(key: string): void {
    collection.discover([key])
    setRestarted(false)
  }

  function draw(): void {
    const keys = drawFrom(deck.held, discovered, handSize).map((card) => card.key)
    setHand((before) => ({ deal: before.deal + 1, keys }))
    reveal(handRef)
  }

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'abilities.title' })}
      back={{ to: '/app/grupo/$groupId/jogadores', params: { groupId } }}
    >
      {total === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'abilities.empty' })}
          description={intl.formatMessage({ id: 'abilities.empty.hint' })}
        />
      ) : (
        <div className="flex flex-col gap-8" data-testid="abilities">
          <StageCard className="@container flex flex-col gap-4">
            <div className="flex flex-col gap-4 @2xl:flex-row @2xl:items-end @2xl:justify-between">
              <div className="flex max-w-prose min-w-0 flex-col gap-3">
                <p className="text-on-stage-muted">
                  <FormattedMessage id="abilities.intro" />
                </p>
                <div className="w-full max-w-sm" data-testid="abilities-progress">
                  <Meter
                    label={intl.formatMessage({ id: 'abilities.progress.label' })}
                    value={found}
                    max={total}
                    valueText={intl.formatMessage({ id: 'abilities.progress' }, { found, total })}
                    tone="onStage"
                  />
                </div>
                <p aria-live="polite" className="text-sm font-semibold text-volt empty:hidden">
                  {complete ? <FormattedMessage id="abilities.complete" /> : null}
                  {restarted ? <FormattedMessage id="abilities.restart.done" /> : null}
                </p>
              </div>
              <div className="flex flex-col gap-2 @md:flex-row @2xl:flex-col @2xl:items-end">
                <button
                  type="button"
                  data-testid="abilities-draw"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-volt px-5 py-1 font-teletext text-base tracking-wider @md:text-lg text-stage uppercase hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt"
                  onClick={draw}
                >
                  <Dices aria-hidden="true" className="size-5 shrink-0" />
                  <span>
                    <FormattedMessage
                      id={dealt.length === 0 ? 'abilities.draw' : 'abilities.draw.more'}
                    />
                    {space}
                    <FormattedMessage id="abilities.draw.count" values={{ found, total }} />
                  </span>
                </button>
                {found === 0 ? null : (
                  <button
                    type="button"
                    data-testid="abilities-restart"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-on-stage-muted hover:text-on-stage focus-visible:outline-2 focus-visible:outline-volt"
                    onClick={() => {
                      collection.restart()
                      setHand((before) => ({ deal: before.deal + 1, keys: [] }))
                      setFilter((before) => ({ ...before, base: new Set() }))
                      setRestarted(true)
                    }}
                  >
                    <RotateCcw aria-hidden="true" className="size-4" />
                    <FormattedMessage id="abilities.restart" />
                  </button>
                )}
              </div>
            </div>
          </StageCard>

          <div ref={handRef} className="scroll-mt-24">
            <Section title={intl.formatMessage({ id: 'abilities.hand' })}>
              {dealt.length === 0 ? (
                <p className="text-sm text-text-muted">
                  <FormattedMessage id="abilities.hand.empty" />
                </p>
              ) : null}
              {/* Until three fit side by side the dealt hand is a strip to swipe; face down, a compact row. */}
              <ul
                className={cn(
                  dealt.length === 0
                    ? 'grid grid-cols-3 gap-3 @2xl/screen:gap-4'
                    : 'scroll-strip -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 *:w-4/5 *:shrink-0 *:snap-center @xl/screen:*:w-5/12 @2xl/screen:mx-0 @2xl/screen:px-0 @4xl/screen:grid @4xl/screen:grid-cols-3 @4xl/screen:overflow-visible @4xl/screen:pb-0 @4xl/screen:*:w-auto',
                )}
                data-testid="abilities-hand"
              >
                {dealt.length === 0
                  ? Array.from({ length: handSize }, (_, index) => (
                      <FaceDown key={index} testId={`abilities-hand-facedown-${String(index)}`} />
                    ))
                  : dealt.map((card, index) => (
                      <AbilityCard
                        key={`${String(hand.deal)}:${card.key}`}
                        card={card}
                        discovered={discovered.has(card.key)}
                        onDiscover={discover}
                        ratings={insights.ratings}
                        viewerId={viewerId}
                        testId={`abilities-hand-${String(index)}`}
                      />
                    ))}
              </ul>
            </Section>
          </div>

          <div className="grid grid-cols-1 items-start gap-8 @4xl/screen:grid-cols-2">
            <Section title={intl.formatMessage({ id: 'abilities.quiz' })}>
              <Quiz
                held={deck.held}
                members={members}
                discovered={discovered}
                onDiscover={discover}
              />
            </Section>
            <Section title={intl.formatMessage({ id: 'abilities.byPlayer' })}>
              <WhoHas byPlayer={deck.byPlayer} discovered={discovered} />
            </Section>
          </div>

          <Section title={intl.formatMessage({ id: 'abilities.deck' })}>
            <div className="flex flex-col gap-4">
              <div
                role="group"
                aria-label={intl.formatMessage({ id: 'abilities.filter' })}
                className="-mx-4 flex gap-2 overflow-x-auto px-4 scroll-strip @2xl/screen:mx-0 @2xl/screen:flex-wrap @2xl/screen:px-0"
              >
                {filters.map((option) => (
                  <Chip
                    key={option.value}
                    active={filter.value === option.value}
                    data-testid={`abilities-filter-${option.value}`}
                    onClick={() => {
                      setFilter({ value: option.value, base: discovered })
                    }}
                  >
                    <FormattedMessage id={option.label} />
                  </Chip>
                ))}
              </div>
              {shown.length === 0 ? (
                <EmptyState title={intl.formatMessage({ id: 'abilities.filter.none' })} />
              ) : (
                <ul
                  className="grid grid-cols-1 gap-4 @xl/screen:grid-cols-2 @4xl/screen:grid-cols-3 @7xl/screen:grid-cols-4"
                  data-testid="abilities-deck"
                >
                  {shown.map((card) => (
                    <AbilityCard
                      key={card.key}
                      card={card}
                      discovered={discovered.has(card.key)}
                      onDiscover={discover}
                      ratings={insights.ratings}
                      viewerId={viewerId}
                      testId={`ability-${card.key}`}
                    />
                  ))}
                </ul>
              )}
            </div>
          </Section>
        </div>
      )}
    </Screen>
  )
}
