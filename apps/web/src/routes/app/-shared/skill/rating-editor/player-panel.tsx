import { bandTargets, displayName, skillScore, type SkillScore } from '@repo/domain'
import { ListChecks, Minus, Plus, Scale, Undo2, X } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { FieldHelp } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { comma } from '@/lib/punctuation'
import { PlayerAvatar } from '../../player-avatar'
import { PositionAbbreviation } from '../../position-abbreviation'
import { PlaceInGroup } from '../place-in-group'
import { ScoreChip } from '../score-chip'
import { Duel, type Rival } from './duel'
import { valueOn, type ScaleAttribute, type ScaleEntry } from './scale'

/** An icon on a phone's bar, where the row is short; the word beside it once there is a column. */
function Action({
  label,
  icon,
  testId,
  onClick,
}: {
  label: string
  icon: ReactNode
  testId: string
  onClick: () => void
}) {
  return (
    <Tooltip label={label}>
      <button
        type="button"
        data-testid={testId}
        className={cn(chipClass(false), 'shrink-0 px-3 max-md:min-w-11')}
        onClick={onClick}
      >
        {icon}
        <span className="sr-only @4xl/scale:not-sr-only">{label}</span>
      </button>
    </Tooltip>
  )
}

/**
 * The player in hand: where they sit, the buttons that make the scale's one
 * move, and the ways to a finer edit. A bar under the scale on a phone, a
 * card beside it when there is room.
 */
export function PlayerPanel({
  entry,
  attribute,
  attributeLabel,
  others,
  sameRung,
  rivals,
  projected,
  start,
  dueling,
  onDuelChange,
  onPlace,
  onRevert,
  onKeepMine,
  onAttributes,
  onDeselect,
}: {
  entry: ScaleEntry
  attribute: ScaleAttribute
  attributeLabel: string
  /** Everyone else's value for the number on the scale. */
  others: readonly number[]
  /** Who shares the rung, by name. */
  sameRung: readonly string[]
  rivals: readonly Rival[]
  /** The Nota with the draft applied; `null` when nothing is known. */
  projected: SkillScore | null
  /** Where the first press of + or - puts someone nobody rated. */
  start: number
  dueling: boolean
  onDuelChange: (dueling: boolean) => void
  /** `next`: a first rating, after which the next player waiting comes to hand. */
  onPlace: (score: SkillScore, then?: 'next') => void
  /** Drops this player's unsaved changes, back to what is stored. */
  onRevert: () => void
  onKeepMine: () => void
  onAttributes: () => void
  onDeselect: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const { person, value } = entry
  const { player } = person
  const name = displayName(player)
  const saved = valueOn(person.saved, player.position, attribute)

  function nudge(by: number): void {
    onPlace(skillScore(value === null ? start : value + by))
  }

  return (
    <section
      aria-label={name}
      className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3"
      data-testid="scale-player"
    >
      <div className="flex items-center gap-2">
        <PlayerAvatar player={player} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-semibold">
            <span className="truncate">{name}</span>
            <PositionAbbreviation position={player.position} />
          </p>
          {value === null ? (
            <p className="text-xs text-text-muted">
              <FormattedMessage id="ratingScale.player.unrated" />
            </p>
          ) : (
            <PlaceInGroup value={value} others={others} testId="scale-player-place" />
          )}
        </div>
        <IconButton
          label={intl.formatMessage({ id: 'ratingScale.player.deselect' }, { name })}
          data-testid="scale-player-deselect"
          onClick={onDeselect}
        >
          <X aria-hidden="true" />
        </IconButton>
      </div>

      {person.conflict ? (
        <div
          role="note"
          className="flex flex-col gap-2 rounded-lg border border-warning p-2 text-sm"
          data-testid="scale-conflict"
        >
          <p>
            <FormattedMessage
              id="ratingScale.conflict"
              values={{ name, theirs: format.score(saved), mine: format.score(value) }}
            />
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="max-md:min-h-11"
              data-testid="scale-conflict-theirs"
              onClick={onRevert}
            >
              <FormattedMessage id="ratingScale.conflict.theirs" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="max-md:min-h-11"
              data-testid="scale-conflict-mine"
              onClick={onKeepMine}
            >
              <FormattedMessage id="ratingScale.conflict.mine" />
            </Button>
          </div>
        </div>
      ) : null}

      {dueling ? (
        <Duel
          key={player.id}
          player={player}
          rivals={rivals}
          attribute={attribute === 'overall' ? undefined : attributeLabel}
          onDone={(score) => {
            onDuelChange(false)
            onPlace(score, 'next')
          }}
          onStop={() => {
            onDuelChange(false)
          }}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <IconButton
              label={intl.formatMessage({ id: 'ratingScale.player.less' })}
              className="border border-border"
              disabled={value === 0}
              data-testid="scale-player-less"
              onClick={() => {
                nudge(-1)
              }}
            >
              <Minus aria-hidden="true" />
            </IconButton>
            <ScoreChip value={value} />
            <IconButton
              label={intl.formatMessage({ id: 'ratingScale.player.more' })}
              className="border border-border"
              disabled={value === 100}
              data-testid="scale-player-more"
              onClick={() => {
                nudge(1)
              }}
            >
              <Plus aria-hidden="true" />
            </IconButton>
            <span className="flex-1" />
            <Action
              label={intl.formatMessage({ id: 'ratingScale.player.compare' })}
              icon={<Scale aria-hidden="true" className="size-4" />}
              testId="scale-player-compare"
              onClick={() => {
                onDuelChange(true)
              }}
            />
            <Action
              label={intl.formatMessage({ id: 'ratingScale.player.attributes' })}
              icon={<ListChecks aria-hidden="true" className="size-4" />}
              testId="scale-player-attributes"
              onClick={onAttributes}
            />
          </div>

          {/* On a phone only for someone with no number yet: after that, a nudge or a rung is nearer. */}
          <div
            role="group"
            aria-label={intl.formatMessage({ id: 'ratingScale.bands' })}
            className={cn(
              'scroll-strip -mx-3 gap-1.5 overflow-x-auto px-3 @4xl/scale:mx-0 @4xl/scale:flex @4xl/scale:flex-wrap @4xl/scale:px-0',
              value === null ? 'flex' : 'hidden',
            )}
          >
            {bandTargets.map(({ band, score }) => (
              <button
                key={band}
                type="button"
                aria-pressed={value === score}
                data-testid={`scale-band-${band}`}
                className={cn(chipClass(value === score), 'shrink-0 px-3')}
                onClick={() => {
                  onPlace(score, 'next')
                }}
              >
                <FormattedMessage
                  id="ratingScale.bandTarget"
                  values={{
                    band: intl.formatMessage({ id: `ratingScale.band.short.${band}` }),
                    score,
                  }}
                />
              </button>
            ))}
          </div>

          {person.pending && !person.conflict ? (
            <button
              type="button"
              data-testid="scale-player-back"
              className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold underline underline-offset-4 md:min-h-8"
              onClick={onRevert}
            >
              <Undo2 aria-hidden="true" className="size-4" />
              {saved === null ? (
                <FormattedMessage id="ratingScale.player.back.unrated" />
              ) : (
                <FormattedMessage
                  id="ratingScale.player.back"
                  values={{ score: format.score(saved) }}
                />
              )}
            </button>
          ) : null}

          <div className="hidden flex-col gap-1 text-sm text-text-muted @4xl/scale:flex">
            {value === null ? null : (
              <p data-testid="scale-player-same">
                {sameRung.length === 0 ? (
                  <FormattedMessage id="ratingScale.player.alone" />
                ) : (
                  <FormattedMessage
                    id="ratingScale.player.same"
                    values={{ names: sameRung.join(comma) }}
                  />
                )}
              </p>
            )}
            {projected === null ? null : (
              <p className="flex items-center gap-1">
                <FormattedMessage
                  id="ratingScale.player.rating"
                  values={{ rating: format.score(projected) }}
                />
                <FieldHelp
                  label={intl.formatMessage({ id: 'attribute.rating' })}
                  help={intl.formatMessage({ id: 'ratingScale.player.rating.help' })}
                />
              </p>
            )}
          </div>
        </>
      )}
    </section>
  )
}
