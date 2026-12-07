import { displayName, type Player, type PlayerId } from '@repo/domain'
import { Check, Dices, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { StageCard } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { abilityIcon, abilityText } from '../../-shared/abilities/ability-card'
import { shuffled, type AbilityCard } from '../../-shared/abilities/deck'

/** One who has it and three who do not, at most. */
const optionCount = 4

type Round = { card: AbilityCard; options: readonly Player[] }

/** A round for a card that someone outside its holders can be mistaken for; undiscovered first. */
function nextRound(
  held: readonly AbilityCard[],
  members: readonly Player[],
  discovered: ReadonlySet<string>,
  last: string | undefined,
): Round | undefined {
  const playable = held.filter((card) => card.key !== last && card.holders.length < members.length)
  const fresh = playable.filter((card) => !discovered.has(card.key))
  const [card] = shuffled(fresh.length > 0 ? fresh : playable)
  if (card === undefined) return undefined
  const [answer] = shuffled(card.holders)
  if (answer === undefined) return undefined
  const others = shuffled(members.filter((player) => !card.holders.includes(player)))
  return { card, options: shuffled([answer, ...others.slice(0, optionCount - 1)]) }
}

/**
 * A guessing game over the deck: an ability, a few faces, pick who has it.
 * Every answer, right or wrong, turns the card over in the collection.
 */
export function Quiz({
  held,
  members,
  discovered,
  onDiscover,
}: {
  held: readonly AbilityCard[]
  members: readonly Player[]
  discovered: ReadonlySet<string>
  onDiscover: (key: string) => void
}) {
  const intl = useIntl()
  const [round, setRound] = useState<Round | undefined>()
  const [picked, setPicked] = useState<PlayerId | undefined>()
  const [score, setScore] = useState({ right: 0, played: 0 })
  const heading = useRef<HTMLHeadingElement>(null)
  const playable = held.some((card) => card.holders.length < members.length)

  function deal(): void {
    setRound(nextRound(held, members, discovered, round?.card.key))
    setPicked(undefined)
    window.requestAnimationFrame(() => heading.current?.focus())
  }

  function guess(current: Round, player: Player): void {
    if (picked !== undefined) return
    const right = current.card.holders.includes(player)
    setPicked(player.id)
    setScore((before) => ({ right: before.right + (right ? 1 : 0), played: before.played + 1 }))
    onDiscover(current.card.key)
  }

  if (!playable) {
    return (
      <StageCard className="flex flex-col gap-2" data-testid="abilities-quiz">
        <p className="text-sm text-on-stage-muted">
          <FormattedMessage id="abilities.quiz.none" />
        </p>
      </StageCard>
    )
  }

  const scoreLine = (
    <p className="font-teletext text-base tracking-widest text-on-stage-muted uppercase">
      <FormattedMessage
        id="abilities.quiz.score"
        values={{ right: score.right, played: score.played }}
      />
    </p>
  )

  if (round === undefined) {
    return (
      <StageCard className="flex flex-col items-start gap-4" data-testid="abilities-quiz">
        <p className="text-on-stage-muted">
          <FormattedMessage id="abilities.quiz.intro" />
        </p>
        <button
          type="button"
          data-testid="abilities-quiz-start"
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-volt px-5 font-semibold text-stage hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt"
          onClick={deal}
        >
          <Dices aria-hidden="true" className="size-5" />
          <FormattedMessage id="abilities.quiz.start" />
        </button>
        {scoreLine}
      </StageCard>
    )
  }

  const { name, about } = abilityText(intl, round.card.ability)
  const Icon = abilityIcon(round.card.ability)
  const answered = picked !== undefined
  const wasRight = answered && round.card.holders.some((player) => player.id === picked)
  const names = intl.formatList(round.card.holders.map(displayName), { type: 'conjunction' })

  return (
    <StageCard className="@container flex flex-col gap-4" data-testid="abilities-quiz">
      <div className="flex items-start gap-3">
        <Icon aria-hidden="true" className="size-10 shrink-0 text-volt" />
        <div className="flex min-w-0 flex-col gap-1">
          <h3
            ref={heading}
            tabIndex={-1}
            className="font-stencil text-2xl leading-none break-words uppercase focus-visible:outline-volt"
          >
            {name}
          </h3>
          {about === undefined ? null : (
            <p className="text-sm break-words text-on-stage-muted">{about}</p>
          )}
        </div>
      </div>
      <ul
        aria-label={intl.formatMessage({ id: 'abilities.quiz.options' }, { name })}
        className="grid grid-cols-1 gap-2 @sm:grid-cols-2"
      >
        {round.options.map((player) => {
          const holds = round.card.holders.includes(player)
          const chosen = player.id === picked
          return (
            <li key={player.id}>
              <button
                type="button"
                aria-pressed={chosen}
                aria-disabled={answered || undefined}
                data-testid={`abilities-quiz-option-${player.id}`}
                className={cn(
                  'flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left font-semibold focus-visible:outline-2 focus-visible:outline-volt',
                  !answered && 'border-stage-line hover:border-volt hover:bg-stage-raised',
                  answered && holds && 'border-volt bg-stage-raised text-volt',
                  answered && !holds && chosen && 'border-stage-line line-through opacity-80',
                  answered && !holds && !chosen && 'border-stage-line opacity-50',
                )}
                onClick={() => {
                  guess(round, player)
                }}
              >
                <PlayerAvatar
                  player={player}
                  size="sm"
                  zoomable={false}
                  className="border-stage-line"
                />
                <span className="min-w-0 flex-1 truncate">{displayName(player)}</span>
                {answered && holds ? (
                  <Check aria-hidden="true" className="size-5 shrink-0" />
                ) : null}
                {answered && chosen && !holds ? (
                  <X aria-hidden="true" className="size-5 shrink-0" />
                ) : null}
              </button>
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stage-line pt-3">
        <div aria-live="polite" className="flex min-w-0 flex-col gap-1">
          {answered ? (
            <p className={cn('font-semibold', wasRight ? 'text-volt' : 'text-on-stage')}>
              <FormattedMessage
                id={wasRight ? 'abilities.quiz.right' : 'abilities.quiz.wrong'}
                values={{ names }}
              />
            </p>
          ) : null}
          {scoreLine}
        </div>
        <button
          type="button"
          data-testid="abilities-quiz-next"
          className={cn(
            'inline-flex min-h-11 items-center gap-2 rounded-full px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt',
            answered
              ? 'bg-volt text-stage hover:opacity-90'
              : 'border border-stage-line text-on-stage hover:border-volt',
          )}
          onClick={deal}
        >
          <Dices aria-hidden="true" className="size-5" />
          <FormattedMessage id="abilities.quiz.next" />
        </button>
      </div>
    </StageCard>
  )
}
