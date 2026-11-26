import {
  fullName,
  detailValue,
  displayName,
  fieldGroups,
  groupValue,
  initials,
  type AttributeName,
  type Attributes,
  type Player,
  type SkillScore,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { Flag } from '../country'

type Face = { key: string; short: MessageKey; name: MessageKey; value: SkillScore | null }

/** A goalkeeper's card lists these instead of the field groups. */
const keeperFaces = [
  'diving',
  'handling',
  'kicking',
  'reflexes',
  'keeperPositioning',
] as const satisfies readonly AttributeName[]

/** What the face of the card lists: six groups, or a goalkeeper's five skills. */
export function cardFaces(attributes: Attributes, goalkeeper: boolean): readonly Face[] {
  if (goalkeeper) {
    return keeperFaces.map((name) => ({
      key: name,
      short: `attribute.short.${name}`,
      name: `attribute.${name}`,
      value: detailValue(attributes, 'goalkeeping', name),
    }))
  }
  return fieldGroups.map((group) => ({
    key: group,
    short: `attribute.short.${group}`,
    name: `attribute.group.${group}`,
    value: groupValue(attributes, group),
  }))
}

/**
 * The player's card: the rating, the position and what the attributes add up
 * to. Gold is the award palette; the card shows numbers only, never money or
 * trust, which stay in the calm part of the screen.
 */
export function PlayerCard({
  player,
  score,
  attributes,
}: {
  player: Player
  score: SkillScore | null
  attributes: Attributes
}) {
  const intl = useIntl()
  const format = useFormat()
  const goalkeeper = player.position === 'goalkeeper'
  const faces = cardFaces(attributes, goalkeeper)
  return (
    <figure
      aria-label={intl.formatMessage({ id: 'profile.card' }, { name: displayName(player) })}
      data-testid="player-card"
      className="relative flex w-56 shrink-0 flex-col overflow-hidden rounded-3xl border-2 border-award-edge bg-linear-to-br from-award-shine via-award-edge to-award-shine p-4 pb-6 text-on-award shadow-lg"
    >
      <div className="flex items-start gap-2">
        <div className="flex flex-col items-center">
          <span className="font-display text-5xl leading-none" data-testid="player-card-score">
            <span className="sr-only">
              <FormattedMessage id={score === null ? 'skill.unknown' : 'skill.score'} />
              {space}
            </span>
            <span aria-hidden={score === null || undefined}>{format.score(score)}</span>
          </span>
          <span className="text-sm font-bold">
            <FormattedMessage id={`position.short.${player.position}`} />
          </span>
          {player.country === undefined ? null : (
            <Flag code={player.country} className="mt-2 w-7" />
          )}
        </div>
        <div className="ml-auto">
          <Avatar initials={initials(fullName(player))} size="lg" />
        </div>
      </div>
      <figcaption className="mt-3 truncate border-b border-on-award/30 pb-1 text-center font-display text-xl uppercase">
        {displayName(player)}
      </figcaption>
      <dl className={cn('mt-2 grid gap-1 text-center', goalkeeper ? 'grid-cols-5' : 'grid-cols-6')}>
        {faces.map((face) => (
          <div key={face.key} className="flex min-w-0 flex-col-reverse">
            <dt className="truncate text-xs font-semibold uppercase">
              <abbr title={intl.formatMessage({ id: face.name })} className="no-underline">
                <FormattedMessage id={face.short} />
              </abbr>
            </dt>
            <dd className="font-display text-xl leading-none">{format.score(face.value)}</dd>
          </div>
        ))}
      </dl>
    </figure>
  )
}
