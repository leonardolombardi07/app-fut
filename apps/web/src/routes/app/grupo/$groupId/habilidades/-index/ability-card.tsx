import { displayName, type Player, type PlayerId, type Rating } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Check, CircleHelp, RotateCcw } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { PlayerLink } from '../../../../-shared/player-peek'
import { playstyleIconOf } from '../../../../-shared/skill/playstyle-picker'
import { ScoreChip, shownScore } from '../../../../-shared/skill/score-chip'
import { type Ability, type AbilityCard as Card, type Rarity } from './deck'

/** An ability's name and line, as text: for labels, the game and what screen readers hear. */
export function abilityText(intl: IntlShape, ability: Ability): { name: string; about?: string } {
  if (ability.kind === 'custom') {
    const { label, about } = ability.custom
    return about === undefined ? { name: label } : { name: label, about }
  }
  return {
    name: intl.formatMessage({ id: `playstyle.${ability.playstyle}` }),
    about: intl.formatMessage({ id: `playstyle.${ability.playstyle}.about` }),
  }
}

export function abilityIcon(ability: Ability) {
  return playstyleIconOf(ability.kind === 'custom' ? ability.custom : ability.playstyle)
}

const rarityLabel: Record<Rarity, MessageKey> = {
  unique: 'abilities.rarity.unique',
  rare: 'abilities.rarity.rare',
  common: 'abilities.rarity.common',
  open: 'abilities.rarity.open',
}

/** Scarcer is shinier: the medal colours of the celebration surfaces. */
export const rarityTone: Record<Rarity, string> = {
  unique: 'text-stage-medal-gold',
  rare: 'text-stage-medal-silver',
  common: 'text-stage-medal-bronze',
  open: 'text-on-stage-muted',
}

/* How long, in milliseconds, a mouse rests on a card before it turns. */
const hoverDwell = 300

/* Shown on a card's back at most; the rest are counted. */
const shownHolders = 6

/** Both faces share a cell, so the card is as tall as its taller face and never clips. */
const face =
  'col-start-1 row-start-1 flex min-h-64 min-w-0 flex-col gap-3 rounded-2xl border bg-stage p-4 text-on-stage backface-hidden scanlines'

/**
 * One ability as a card that turns over to show who has it. A mouse turns it
 * by resting on it; a click, a tap, Enter or Space turn it and keep it turned.
 * Turning it adds it to the viewer's collection.
 */
export function AbilityCard({
  card,
  discovered,
  onDiscover,
  ratings,
  viewerId,
  testId,
}: {
  card: Card
  discovered: boolean
  onDiscover: (key: string) => void
  ratings: ReadonlyMap<PlayerId, Rating>
  viewerId: PlayerId
  testId: string
}) {
  const intl = useIntl()
  const [pinned, setPinned] = useState(false)
  const [hovered, setHovered] = useState(false)
  const frontButton = useRef<HTMLButtonElement>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  const dwell = useRef<number | undefined>(undefined)
  const open = card.rarity === 'open'
  const turned = !open && (pinned || hovered)
  const { name, about } = abilityText(intl, card.ability)
  const Icon = abilityIcon(card.ability)

  function turn(): void {
    setPinned(true)
    onDiscover(card.key)
    /* The front goes inert as it turns: focus follows to the back. */
    window.requestAnimationFrame(() => backButton.current?.focus())
  }

  function turnBack(): void {
    setPinned(false)
    setHovered(false)
    window.requestAnimationFrame(() => frontButton.current?.focus())
  }

  return (
    <li
      className="perspective-distant"
      data-testid={testId}
      data-turned={turned}
      onPointerEnter={(event) => {
        if (open || event.pointerType !== 'mouse') return
        /* Only a pointer that rests on it turns it, not one passing over. */
        dwell.current = window.setTimeout(() => {
          setHovered(true)
          onDiscover(card.key)
        }, hoverDwell)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'mouse') return
        window.clearTimeout(dwell.current)
        setHovered(false)
      }}
    >
      <div
        className={cn(
          'grid h-full grid-cols-1 transition-transform duration-500 ease-out transform-3d motion-reduce:transition-none',
          turned && 'rotate-y-180',
        )}
      >
        <div
          inert={turned}
          className={cn(
            face,
            'relative',
            open ? 'border-dashed border-stage-line' : 'border-stage-line shadow-volt',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                'font-teletext text-base leading-none tracking-widest uppercase',
                rarityTone[card.rarity],
              )}
            >
              <FormattedMessage id={rarityLabel[card.rarity]} />
            </span>
            {discovered && !open ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-volt px-2 py-0.5 text-xs font-semibold text-volt">
                <Check aria-hidden="true" className="size-3.5" />
                <FormattedMessage id="abilities.found" />
              </span>
            ) : null}
          </div>
          <div className="flex items-start gap-3">
            <Icon
              aria-hidden="true"
              className={cn('size-10 shrink-0', open ? 'text-on-stage-muted' : 'text-volt')}
            />
            <h3 className="min-w-0 font-stencil text-2xl leading-none break-words uppercase">
              {name}
            </h3>
          </div>
          {about === undefined ? null : (
            <p className="text-sm break-words text-on-stage-muted">{about}</p>
          )}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-stage-line pt-3">
            {open ? (
              <p className="text-sm text-on-stage-muted">
                <FormattedMessage id="abilities.open" />
              </p>
            ) : (
              <>
                <span className="text-xs text-on-stage-muted">
                  <FormattedMessage
                    id="abilities.holders"
                    values={{ count: card.holders.length }}
                  />
                </span>
                {/* Covers the card: a press anywhere on it turns it over. */}
                <button
                  ref={frontButton}
                  type="button"
                  aria-pressed={false}
                  data-testid={`${testId}-turn`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-volt px-4 text-sm font-semibold text-volt after:absolute after:inset-0 after:rounded-2xl hover:bg-stage-raised focus-visible:outline-2 focus-visible:outline-volt"
                  onClick={turn}
                >
                  <FormattedMessage id="abilities.flip" />
                  <span className="sr-only">
                    {space}
                    {name}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        {open ? null : (
          <div
            inert={!turned}
            className={cn(face, '@container rotate-y-180 border-volt shadow-volt')}
            data-testid={`${testId}-back`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate font-teletext text-base leading-none tracking-widest text-volt uppercase">
                <FormattedMessage id="abilities.back.title" />
                {space}
                {name}
              </p>
              <Icon aria-hidden="true" className="size-6 shrink-0 text-volt" />
            </div>
            <Holders holders={card.holders} ratings={ratings} viewerId={viewerId} />
            <div className="mt-auto flex justify-end border-t border-stage-line pt-3">
              <button
                ref={backButton}
                type="button"
                aria-pressed={true}
                data-testid={`${testId}-turn-back`}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-stage-line px-4 text-sm font-semibold text-on-stage hover:border-volt focus-visible:outline-2 focus-visible:outline-volt"
                onClick={turnBack}
              >
                <RotateCcw aria-hidden="true" className="size-4" />
                <FormattedMessage id="abilities.flipBack" />
                <span className="sr-only">
                  {space}
                  {name}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </li>
  )
}

/** A score on the dark card: a known one in volt, an unknown one dashed in the card's line. */
function StageScore({
  rating,
  size,
  className,
}: {
  rating: Rating | undefined
  size?: 'sm' | 'base'
  className?: string
}) {
  const value = shownScore(rating)
  return (
    <ScoreChip
      value={value}
      {...(size === undefined ? {} : { size })}
      className={cn(value === null ? 'border-stage-line' : 'bg-volt text-stage', className)}
    />
  )
}

/** A minor is named plainly: no stencil, no volt beside them. */
function nameClass(player: Player, big: boolean): string {
  if (player.ageBand === 'teen') return 'font-semibold'
  return big
    ? 'font-stencil text-2xl leading-none uppercase @2xs:text-3xl'
    : 'font-stencil text-xl uppercase'
}

function Holders({
  holders,
  ratings,
  viewerId,
}: {
  holders: readonly Player[]
  ratings: ReadonlyMap<PlayerId, Rating>
  viewerId: PlayerId
}) {
  const [only] = holders
  if (holders.length === 1 && only !== undefined) {
    /* One holder: their face and number take the card, as a player card would. */
    return (
      <div className="flex flex-1 flex-col items-start justify-center gap-3 @2xs:flex-row @2xs:items-center @2xs:justify-start @2xs:gap-4">
        <PlayerLink playerId={only.id} redundant className="shrink-0 rounded-full hover:opacity-80">
          <PlayerAvatar player={only} size="lg" zoomable={false} className="border-stage-line" />
        </PlayerLink>
        <div className="flex min-w-0 flex-col gap-2">
          <PlayerLink
            playerId={only.id}
            className={cn(
              'break-words underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-volt',
              nameClass(only, true),
            )}
          >
            <You player={only} viewerId={viewerId}>
              {displayName(only)}
            </You>
          </PlayerLink>
          <StageScore rating={ratings.get(only.id)} className="self-start" />
        </div>
      </div>
    )
  }
  const rest = holders.length - shownHolders
  return (
    <ul className="flex flex-col gap-2">
      {holders.slice(0, shownHolders).map((player) => (
        <li key={player.id} className="flex items-center gap-2">
          <PlayerLink playerId={player.id} redundant className="shrink-0 rounded-full">
            <PlayerAvatar
              player={player}
              size="sm"
              zoomable={false}
              className="border-stage-line"
            />
          </PlayerLink>
          <PlayerLink
            playerId={player.id}
            className={cn(
              'min-w-0 flex-1 truncate underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-volt',
              nameClass(player, false),
            )}
          >
            <You player={player} viewerId={viewerId}>
              {displayName(player)}
            </You>
          </PlayerLink>
          <StageScore rating={ratings.get(player.id)} size="sm" />
        </li>
      ))}
      {rest > 0 ? (
        <li className="text-sm text-on-stage-muted">
          <FormattedMessage id="abilities.more" values={{ count: rest }} />
        </li>
      ) : null}
    </ul>
  )
}

/** The viewer's own name, marked so they find themself first. */
function You({
  player,
  viewerId,
  children,
}: {
  player: Player
  viewerId: PlayerId
  children: ReactNode
}) {
  return player.id === viewerId && player.ageBand !== 'teen' ? (
    <span className="text-volt">{children}</span>
  ) : (
    <>{children}</>
  )
}

/** A card not dealt yet: its back, a shape to fill. */
export function FaceDown({ testId }: { testId: string }) {
  const intl = useIntl()
  return (
    <li
      className="flex min-h-32 items-center @2xl/screen:min-h-64 justify-center rounded-2xl border border-dashed border-stage-line bg-stage scanlines"
      data-testid={testId}
    >
      <CircleHelp
        role="img"
        aria-label={intl.formatMessage({ id: 'abilities.hand.facedown' })}
        className="size-10 text-stage-line @2xl/screen:size-16"
      />
    </li>
  )
}
